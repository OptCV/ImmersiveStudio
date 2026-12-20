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
import { createSocket } from "node:dgram";
import { once } from "node:events";
import loopback from "../examples/profiles/loopback.json";
import { Installation } from "../src/server/installation";
import { simulation } from "../src/server/simulation";
import { ddpProfile } from "../src/lighting/mapping";
import { deliver, outputRoot } from "../src/build/delivery";
import { runContext } from "../src/build/tools";

test("standalone Player validates transfers, serves ranges, restores the prior selection and runs offline", async () => {
  const temp = mkdtempSync(join(tmpdir(), "Player test "));
  const cwd = join(temp, "installation");
  const home = join(cwd, "data");
  cpSync(process.env.PLAYER_TEST_DIST || "player-dist", cwd, {
    recursive: true,
  });
  const base = "http://127.0.0.1:5174";
  let service: ReturnType<typeof Bun.spawn> | undefined;
  const state = async () =>
    (await fetch(base + "/api/player")).json() as Promise<{
      choices: string[];
      warning: string;
    }>;
  async function launch(path?: string, mode = "--simulate") {
    if (service) {
      service.kill();
      await service.exited;
    }
    service = Bun.spawn(
      [process.execPath, "player.js", ...(path ? [path] : []), mode],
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
    const post = (action: string, body: unknown, token = "") =>
      fetch(base + "/api/" + action, {
        method: "POST",
        headers: {
          Origin: base,
          "Content-Type": "application/json",
          "X-Player": "review",
          "X-Session": token,
        },
        body: JSON.stringify(body),
      });
    const sim = (action: string, body: unknown, token = "") =>
      post("simulation/" + action, body, token);
    expect((await post("ddp/arm", { id })).status).toBe(404);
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
    // The test always writes a new isolated, numeric loopback-only destination.
    const socket = createSocket("udp4");
    const packets: Buffer[] = [];
    socket.on("message", (p) => packets.push(p));
    socket.bind(4048, "127.0.0.1");
    await once(socket, "listening");
    try {
      writeFileSync(
        join(home, "device.json"),
        JSON.stringify({ ...loopback, destination: "127.0.0.1" }),
      );
      await launch(undefined, "--ddp");
      const armed = async () =>
        (
          (await (await fetch(base + "/api/health")).json()) as {
            armed: boolean;
          }
        ).armed;
      const ddp = (action: string, body: unknown, t = "") =>
        post("ddp/" + action, body, t);
      const state = (await (await fetch(base + "/api/player")).json()) as {
        device: { instance: string; loopback: boolean };
      };
      expect(state.device.loopback).toBe(true);
      expect(JSON.stringify(state)).not.toContain("127.0.0.1");
      const arm = { id, instance: state.device.instance };
      expect(await armed()).toBe(false);
      expect((await sim("start", { id })).status).toBe(404);
      expect((await ddp("frame", sample, token)).status).toBe(409);
      expect((await ddp("arm", { id })).status).toBe(400);
      expect(
        (await ddp("arm", { ...arm, destination: "127.0.0.1" })).status,
      ).toBe(400);
      const start = async () =>
        ((await (await ddp("arm", arm)).json()) as { token: string }).token;
      const firstToken = await start();
      expect(await armed()).toBe(true);
      expect((await ddp("arm", arm)).status).toBe(409);
      expect((await ddp("stop", {}, token)).status).toBe(409);
      expect((await ddp("frame", sample, firstToken)).status).toBe(400);
      expect(packets.length).toBe(0);
      const frame = {
        ...sample,
        settings: { ...sample.settings, profile: "device" },
      };
      const response = await ddp("frame", frame, firstToken);
      expect(response.headers.get("X-Light-Frame")).toBe("183");
      const track = readFileSync(join(master, "lighting.rgb"));
      const expected = track
        .subarray(183 * 300, 184 * 300)
        .map((x) => Math.min(25, Math.round(x * 0.1)));
      expect(expected.some(Boolean)).toBe(true);
      expect(Buffer.from(await response.arrayBuffer()).equals(expected)).toBe(
        true,
      );
      expect((await ddp("frame", frame, firstToken)).status).toBe(409);
      await Bun.sleep(2000);
      expect(packets.length).toBe(2);
      expect(packets[0].subarray(10).equals(expected)).toBe(true);
      expect(packets[1].subarray(10).equals(Buffer.alloc(300))).toBe(true);
      await Bun.sleep(3500);
      expect(await armed()).toBe(false);
      expect((await ddp("hold", {}, firstToken)).status).toBe(409);
      const nextToken = await start();
      expect((await ddp("frame", frame, firstToken)).status).toBe(409);
      expect((await ddp("frame", frame, nextToken)).ok).toBe(true);
      expect((await ddp("stop", {}, nextToken)).ok).toBe(true);
      await Bun.sleep(100);
      expect(packets.at(-2)!.subarray(10).equals(expected)).toBe(true);
      expect(packets.at(-1)!.subarray(10).equals(Buffer.alloc(300))).toBe(true);
      packets.length = 0;
      const walkthrough = Bun.spawn(["node", "browser/ddp.ts"], {
        stdout: "inherit",
        stderr: "inherit",
      });
      expect(await walkthrough.exited).toBe(0);
      expect(await armed()).toBe(false);
      expect(
        packets.some(
          (p) => p[10] === 3 && p[11] === 0 && p[12] === 0 && p[65] === 3,
        ),
      ).toBe(true);
      expect(packets.at(-1)!.subarray(10).equals(Buffer.alloc(300))).toBe(true);
      // Inject a send failure after activation, with no device socket.
      const install = new Installation(home);
      await install.open();
      let blackouts = 0;
      const { destination, ...mapping } = loopback;
      const failed = simulation(install, base, {
        info: {
          profile: ddpProfile.parse(mapping),
          instance: arm.instance,
          loopback: true,
        },
        send() {
          throw Error("Send failed");
        },
        blackout() {
          blackouts++;
        },
        close() {},
      });
      try {
        const request = (path: string, data: unknown, token = "") =>
          failed.api.request(path, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Origin: base,
              "X-Player": "review",
              "X-Session": token,
            },
            body: JSON.stringify(data),
          });
        const owner = (await (await request("/arm", arm)).json()) as {
          token: string;
        };
        expect((await request("/frame", frame, owner.token)).status).toBe(503);
        expect(blackouts).toBe(1);
        expect(failed.armed).toBe(false);
        expect((await request("/frame", frame, owner.token)).status).toBe(409);
      } finally {
        failed.close();
      }
    } finally {
      socket.close();
    }
    await launch();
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
