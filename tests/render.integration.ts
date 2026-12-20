import { expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, copyFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { prepare, capture, inBrowser } from "../src/build/capture";
import { runContext } from "../src/build/tools";
import { proofFrames } from "../src/build/delivery";
import { proofs } from "../src/build/proofs";
import { reference } from "../src/core/source";
import { compile } from "../src/lighting/compiler";
import { PNG } from "pngjs";

test("source-only Canvas and wall proof, independent of the media toolchain", async () => {
  const folder = mkdtempSync(resolve("node_modules/render-test-"));
  const run = runContext();
  try {
    const doc = structuredClone(reference);
    doc.lighting.mode = "cinematic";
    const picks = proofFrames(360);
    const input = await prepare("examples/aurel", doc);
    const stills = new Map<number, Buffer>();
    let frame = 0;
    await capture(run, input, async (png) => {
      if (picks.includes(frame)) {
        const { width, height } = PNG.sync.read(png);
        expect([width, height]).toEqual([1080, 1920]);
        stills.set(frame, png);
      }
      if (frame % 60 === 0)
        console.log(
          "Source frame",
          frame,
          "RSS MiB",
          Math.round(process.memoryUsage().rss / 1048576),
        );
      frame++;
    });
    expect(frame).toBe(360);
    expect(Array.from(stills.keys())).toEqual([0, 120, 180, 255, 359]);
    const { code, ...data } = input;
    const peak = stills.get(180)!;
    const readPeak = () =>
      inBrowser(run, code, async (page) => {
        await page.evaluate((input) => window.setup(input), data);
        const { png } = await page.evaluate(() => window.capture(180));
        return Buffer.from(png, "base64");
      });
    const bloom = doc.lighting.cues.find((cue) => cue.effect === "bloom")!;
    bloom.intensity = 0;
    expect((await readPeak()).equals(peak)).toBe(true);
    bloom.intensity = 0.55;
    doc.campaign.markers.glintExit = 195;
    expect((await readPeak()).equals(peak)).toBe(false);
    doc.campaign.markers.glintExit = 180;
    mkdirSync(join(folder, "package"));
    mkdirSync(join(folder, "proofs"));
    const track = compile(doc.lighting, doc.campaign, []);
    await proofs(run, folder, doc, stills, track, 255);
    mkdirSync("proofs", { recursive: true });
    copyFileSync(
      join(folder, "proofs", "approval.png"),
      "proofs/source-wall.png",
    );
    const poster = new Bun.Image(
      await Bun.file(join(folder, "package", "poster.webp")).bytes(),
    );
    const info = await poster.metadata();
    expect([info.format, info.width, info.height]).toEqual([
      "webp",
      1080,
      1920,
    ]);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}, 600000);
