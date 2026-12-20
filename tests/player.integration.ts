import { test, expect } from "bun:test";
import {
  cpSync,
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  existsSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { deliver, outputRoot } from "../src/build/delivery";
import { runContext } from "../src/build/tools";

test("standalone Player validates transfers, serves ranges, restores the prior selection and runs offline", async () => {
  const temp = mkdtempSync(join(tmpdir(), "Player test "));
  const cwd = join(temp, "installation");
  const home = join(cwd, "data");
  cpSync("player-dist", cwd, { recursive: true });
  const base = "http://127.0.0.1:5174";
  let service: ReturnType<typeof Bun.spawn> | undefined;
  const state = async () =>
    (await fetch(base + "/api/player")).json() as Promise<{
      choices: string[];
      warning: string;
    }>;
  async function launch(path?: string) {
    if (service) {
      service.kill();
      await service.exited;
    }
    service = Bun.spawn(
      [process.execPath, "player.js", ...(path ? [path] : []), "--simulate"],
      {
        cwd,
        env: {
          ...process.env,
          PLAYER_HOME: home,
          FFMPEG_PATH: "disabled",
          FFPROBE_PATH: "disabled",
        },
        stderr: "inherit",
        stdout: "inherit",
      },
    );
    for (let i = 0; i < 120; i++) {
      if (service.exitCode !== null) throw Error("Player exited");
      try {
        return await state();
      } catch {
        await Bun.sleep(100);
      }
    }
    throw Error("Player startup timeout");
  }
  const manifest = (dir: string) =>
    JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  const load = async (id: string, range: string) =>
    fetch(base + "/api/packages/" + id + "/files/video.mp4", {
      headers: { Range: range },
    });
  const activate = async (id: string, origin = base) =>
    fetch(base + "/api/player/activate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
        "X-Player": "review",
      },
      body: JSON.stringify({ id }),
    });
  try {
    expect(readdirSync(cwd).sort()).toEqual([
      "player.js",
      "review.css",
      "review.js",
    ]);
    const master =
      process.env.PLAYER_TEST_PACKAGE ||
      (
        await deliver(
          runContext(),
          resolve("examples/aurel"),
          "hybrid",
          outputRoot(temp),
        )
      ).dir;
    const first = join(temp, "first");
    cpSync(master, first, { recursive: true });
    const id = manifest(first).packageId;
    expect((await launch(first)).choices).toEqual([id]);
    const bytes = readFileSync(join(first, "video.mp4"));
    const part = await load(id, "bytes=4-31");
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe(
      "bytes 4-31/" + bytes.length,
    );
    expect(
      Buffer.from(await part.arrayBuffer()).equals(bytes.subarray(4, 32)),
    ).toBe(true);
    expect(
      Buffer.from(await (await load(id, "bytes=-10")).arrayBuffer()).equals(
        bytes.subarray(-10),
      ),
    ).toBe(true);
    for (const range of [
      "bytes=0-1,3-5",
      "bytes=12-1",
      "bytes=" + bytes.length + "-",
      "bytes=-0",
    ])
      expect((await load(id, range)).status).toBe(416);
    expect(
      (await fetch(base + "/api/packages/" + id + "/files/campaign.json"))
        .status,
    ).toBe(404);
    expect((await activate(id, "https://example.invalid")).status).toBe(403);
    expect(existsSync(join(home, "active.json"))).toBe(false);
    const ui = Bun.spawn(["node", "browser/player.ts"], {
      stdout: "inherit",
      stderr: "inherit",
    });
    expect(await ui.exited).toBe(0);
    expect(existsSync(join(home, "active.json"))).toBe(true);
    rmSync(first, { recursive: true });
    expect((await launch()).choices).toEqual([id]);
    const sim = (action: string, body: unknown, token = "") =>
      fetch(base + "/api/simulation/" + action, {
        method: "POST",
        headers: {
          Origin: base,
          "Content-Type": "application/json",
          "X-Player": "review",
          "X-Session": token,
        },
        body: JSON.stringify(body),
      });
    const { token } = (await (await sim("start", { id })).json()) as {
      token: string;
    };
    expect((await sim("start", { id })).status).toBe(409);
    const sample = {
      epoch: 5,
      sequence: 1,
      seconds: 6,
      idle: false,
      settings: {
        profile: "virtual-100",
        offsetMs: 100,
        brightness: 1,
        pattern: "track",
        transport: "normal",
      },
    };
    const received = await sim("frame", sample, token);
    expect(received.headers.get("X-Light-Frame")).toBe("183");
    expect((await received.arrayBuffer()).byteLength).toBe(300);
    expect((await sim("frame", sample, token)).status).toBe(409);
    expect(
      (await sim("frame", { ...sample, epoch: 4, sequence: 200 }, token))
        .status,
    ).toBe(409);
    expect(
      (
        await sim(
          "frame",
          {
            ...sample,
            epoch: 6,
            settings: { ...sample.settings, brightness: 2 },
          },
          token,
        )
      ).status,
    ).toBe(400);
    expect((await sim("stop", {}, token)).ok).toBe(true);
    expect((await sim("frame", { ...sample, epoch: 7 }, token)).status).toBe(
      409,
    );
    const other = "ad-" + "a".repeat(32);
    const candidate = join(temp, "second");
    const make = () => {
      cpSync(master, candidate, { recursive: true });
      const m = manifest(candidate);
      m.packageId = other;
      writeFileSync(join(candidate, "manifest.json"), JSON.stringify(m));
    };
    for (const file of ["video.mp4", "lighting.rgb", "manifest.json"]) {
      make();
      writeFileSync(join(candidate, file), "corrupt");
      const result = await launch(candidate);
      expect(result.choices).toEqual([id]);
      expect(result.warning).toBeTruthy();
      expect((await activate(other)).ok).toBe(false);
    }
    make();
    const m = manifest(candidate);
    m.video.fps = 25;
    writeFileSync(join(candidate, "manifest.json"), JSON.stringify(m));
    expect((await launch(candidate)).choices).toEqual([id]);
    make();
    expect((await launch(candidate)).choices).toEqual([other, id]);
    expect((await activate(other)).ok).toBe(true);
    const installed = join(home, "packages", other);
    writeFileSync(join(installed, "lighting.rgb"), "truncated");
    expect(
      (await fetch(base + "/api/packages/" + other + "/files/lighting.rgb")).ok,
    ).toBe(false);
    expect((await load(other, "bytes=0-")).status).toBe(206);
    expect((await launch()).choices).toEqual([id]);
    rmSync(installed, { recursive: true });
    expect((await launch()).choices).toEqual([id]);
    expect((await activate(id)).ok).toBe(true);
    rmSync(join(home, "packages", id), { recursive: true });
    expect((await launch()).choices).toEqual([]);
  } finally {
    if (service) {
      service.kill();
      await service.exited;
    }
    rmSync(temp, { recursive: true, force: true });
  }
}, 240000);
