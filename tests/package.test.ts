import { test, expect } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { reference } from "../src/core/source";
import { verifyFiles, seal } from "../src/build/package";
import { manifestSchema } from "../src/core/manifest";
import { still } from "../src/build/proofs";
import { beginFlat, loadFlat } from "../src/build/flat";
import { areaOf } from "../src/build/media";

test("strict file integrity and manifest correspondence, independent of video decoding", async () => {
  const root = mkdtempSync(resolve("node_modules/integrity-"));
  try {
    const c = {
      ...reference.campaign,
      canvas: { ...reference.campaign.canvas, width: 12, height: 20 },
    };
    writeFileSync(join(root, "video.mp4"), "digest fixture only");
    writeFileSync(
      join(root, "poster.webp"),
      await new Bun.Image(still(new Uint8Array(720), 12, 20)).webp().buffer(),
    );
    writeFileSync(join(root, "lighting.rgb"), new Uint8Array(108000));
    const m = await seal(
      root,
      "ad-" + "e".repeat(32),
      c,
      reference.lighting,
      255,
    );
    expect(await verifyFiles(root)).toEqual(m);
    for (const change of [
      { mode: "realtime" },
      { version: "2.0.0" },
      { video: { ...m.video, path: "../video.mp4" } },
      { video: { ...m.video, frameCount: 12 } },
      { poster: { ...m.poster, frame: 360 } },
      { lighting: { ...m.lighting, layout: [32, 18, 32, 19] } },
      { address: "local" },
    ])
      expect(manifestSchema.safeParse({ ...m, ...change }).success).toBe(false);
    const path = join(root, "lighting.rgb");
    const bytes = readFileSync(path);
    bytes[5] = 42;
    writeFileSync(path, bytes);
    await expect(verifyFiles(root)).rejects.toThrow("lighting.rgb");
    writeFileSync(join(root, "other"), "unexpected");
    await expect(verifyFiles(root)).rejects.toThrow("four");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
test("flattened reader preserves bytes and fit without inventing layers", () => {
  const root = mkdtempSync(resolve("node_modules/flat-"));
  try {
    const bytes = Buffer.from("0000ftypisom00000000");
    const input = beginFlat(root, {
      bytes,
      options: {
        title: "Clip",
        credit: "Fixture",
        fit: "contain",
        orientation: "portrait",
        color: "#cceeff",
        edge: "top",
        intensity: 0.5,
      },
    });
    expect(input.save(37)).toEqual(loadFlat(root));
    const source = loadFlat(root);
    expect(source.campaign.kind).toBe("flattened");
    expect(source.campaign.frameCount).toBe(37);
    expect(source.campaign.fit).toBe("contain");
    expect("scene" in source).toBe(false);
    expect(readFileSync(join(root, "originals/master.mp4"))).toEqual(bytes);
    expect(
      areaOf({ width: 1920, height: 1080 }, input.target, "contain"),
    ).toEqual({ width: 1080, height: 608, x: 0, y: 656 });
    writeFileSync(
      join(root, "cues.json"),
      JSON.stringify({
        ...source.lighting,
        cues: [{ ...source.lighting.cues[0], end: 38 }],
      }),
    );
    expect(() => loadFlat(root)).toThrow("outside duration");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
