import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { miniature } from "./miniature";
import { PNG } from "pngjs";
import { capture, prepare } from "../src/build/capture";
import {
  encode,
  decode,
  normalizeVideo,
  verifyVideo,
} from "../src/build/media";
import { preflight, runContext } from "../src/build/tools";

test("real Canvas, silent CFR, clean decode, flat fit, damage and running cancellation", async () => {
  const dir = mkdtempSync(resolve("node_modules/media-test-"));
  try {
    const run = runContext(),
      tools = preflight(),
      input = await prepare(dir, miniature());
    const video = join(dir, "first.mp4"),
      target = { width: 180, height: 320, fps: 30, frameCount: 12 };
    const clean: Buffer[] = [];
    const timing = await encode(run, tools, video, target, (sink) =>
      capture(run, input, async (png) => {
        clean.push(PNG.sync.read(png).data);
        sink.write(png);
        await sink.flush();
      }),
    );
    expect(timing.timeBase).toBeTruthy();
    expect(timing.frameCount).toBe(12);
    await decode(run, tools, video, timing, (frame, bytes) => {
      let error = 0;
      for (let i = 0; i < bytes.length; i++)
        error += Math.abs(bytes[i] - clean[frame][i + Math.floor(i / 3)]);
      expect(error / bytes.length).toBeLessThan(8);
    });
    for (const fit of ["crop", "contain"] as const) {
      const flat = await normalizeVideo(
        run,
        tools,
        video,
        join(dir, fit + ".mp4"),
        { width: 320, height: 180, fps: 30 },
        fit,
      );
      expect(flat.timing.frameCount).toBe(12);
      expect(flat.area.width).toBe(fit === "contain" ? 102 : 320);
    }
    const damaged = join(dir, "damaged.mp4");
    writeFileSync(damaged, readFileSync(video).subarray(0, 75));
    await expect(
      normalizeVideo(run, tools, damaged, join(dir, "bad.mp4"), target, "crop"),
    ).rejects.toThrow();
    const controller = new AbortController();
    const canceled = runContext(controller.signal, () => controller.abort());
    // Await Playwright outside Bun's rejection matcher so browser pipe events
    // keep flowing on Windows. A browser launch failure must not count as cancellation.
    const failure = await encode(
      canceled,
      tools,
      join(dir, "cancel.mp4"),
      target,
      (sink) =>
        capture(canceled, input, async (png) => {
          sink.write(png);
          await sink.flush();
        }),
    ).catch((error: unknown) => error);
    expect(controller.signal.aborted).toBe(true);
    expect(failure).toBe(controller.signal.reason);
    expect(await verifyVideo(run, tools, video, target)).toEqual(timing);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 60000);
