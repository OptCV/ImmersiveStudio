import { expect, test } from "bun:test";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  existsSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { deliver, outputRoot } from "../src/build/delivery";
import { verifyFiles, inspect } from "../src/build/package";
import { runContext, preflight } from "../src/build/tools";
import { loadFlat } from "../src/build/flat";
import { miniature } from "./miniature";

test("all modes, immutable verified delivery, lighting-only reuse and shared marker invalidation", async () => {
  const dir = mkdtempSync(resolve("node_modules/delivery-"));
  const root = outputRoot(dir);
  const doc = miniature();
  const save = () => {
    for (const [path, value] of Object.entries({
      campaign: doc.campaign,
      cues: doc.lighting,
      scene: doc.scene,
    }))
      writeFileSync(join(dir, path + ".json"), JSON.stringify(value));
  };
  try {
    save();
    const events: string[] = [];
    const run = runContext(undefined, (phase) => events.push(phase));
    const build = async (mode: "hybrid" | "cinematic" | "ambient") => {
      events.length = 0;
      const result = await deliver(run, dir, mode, root);
      expect(existsSync(join(result.dir, "../proofs/approval.png"))).toBe(true);
      expect(readdirSync(result.dir).length).toBe(4);
      const manifest = await verifyFiles(result.dir);
      expect(manifest.files[1].bytes).toBe(3600);
      return { result, ...manifest };
    };
    const first = await build("hybrid");
    expect(events.includes("Rendering")).toBe(true);
    const repeat = await build("hybrid");
    expect(repeat.packageId).not.toBe(first.packageId);
    expect(repeat.files).toEqual(first.files);
    const ambient = await build("ambient"),
      cinematic = await build("cinematic");
    expect(ambient.files[1]).not.toEqual(cinematic.files[1]);
    expect(ambient.files[0]).toEqual(first.files[0]);
    doc.campaign.revision++;
    doc.lighting.cues[0].intensity = 0.95;
    save();
    const edit = await build("hybrid");
    expect(events).toContain("Reusing verified video");
    expect(edit.files[0]).toEqual(first.files[0]);
    expect(edit.files[1]).not.toEqual(first.files[1]);
    doc.campaign.markers.glintExit = 8;
    doc.campaign.revision++;
    save();
    const moved = await build("hybrid");
    expect(events.includes("Rendering")).toBe(true);
    expect(moved.files[0]).not.toEqual(edit.files[0]);
    expect(moved.files[1]).not.toEqual(edit.files[1]);
    const video = readFileSync(join(moved.result.dir, "video.mp4"));
    const flat = await deliver(
      run,
      {
        bytes: video,
        options: {
          title: "Local",
          credit: "Test",
          fit: "contain",
          orientation: "landscape",
          intensity: 0.5,
          color: "#ff8800",
          edge: "all",
        },
      },
      "cinematic",
      root,
    );
    expect(flat.kind).toBe("flattened");
    const flatDir = join(flat.dir, "../source");
    expect(loadFlat(flatDir).campaign.fit).toBe("contain");
    expect(loadFlat(flatDir).lighting.mode).toBe("cinematic");
    expect(readFileSync(join(flatDir, "originals/master.mp4"))).toEqual(video);
    const again = await deliver(run, flatDir, undefined, root);
    expect((await verifyFiles(again.dir)).files).toEqual(
      (await verifyFiles(flat.dir)).files,
    );
    const cancel = new AbortController();
    doc.campaign.markers.glintExit = 7;
    save();
    const failure = await deliver(
      runContext(cancel.signal, (phase) => {
        if (phase === "Rendering") cancel.abort();
      }),
      dir,
      "ambient",
      root,
    ).catch((error: unknown) => error);
    expect(cancel.signal.aborted).toBe(true);
    expect(failure).toBe(cancel.signal.reason);
    expect(readdirSync(root).filter((n) => n.startsWith(".building-"))).toEqual(
      [],
    );
    expect(
      (await inspect(run, preflight(), first.result.dir)).timing.frameCount,
    ).toBe(12);
    writeFileSync(join(first.result.dir, "lighting.rgb"), new Uint8Array(3600));
    await expect(inspect(run, preflight(), first.result.dir)).rejects.toThrow(
      "Integrity",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 120000);
