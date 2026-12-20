import { test, expect } from "bun:test";
import { sampleRGB } from "../src/lighting/track";
import { watch, type Sample } from "../src/player/clock";
import { atSeconds } from "../src/core/time";
import type { Manifest } from "../src/core/manifest";
const clock: Manifest["video"] = {
  path: "video.mp4",
  codec: "h264",
  width: 1080,
  height: 1920,
  fps: 30,
  frameCount: 360,
  loop: true,
  firstPts: 0,
  color: "bt709-limited-yuv420p",
};
test("light lookup, signed offset and direct loop indexing", () => {
  const rgb = new Uint8Array(108000);
  rgb[54054] = 251;
  expect(sampleRGB(rgb, atSeconds(6, clock), 360)[54]).toBe(251);
  expect(() => sampleRGB(rgb, 360, 360)).toThrow();
  expect([0, 4, 6, 11.99, 12, 1204].map((t) => atSeconds(t, clock))).toEqual([
    0, 120, 180, 359, 0, 120,
  ]);
  expect([100, -100].map((n) => atSeconds(6, clock, n))).toEqual([183, 177]);
  expect(atSeconds(0, clock, -100)).toBe(357);
  expect(atSeconds(0, { ...clock, loop: false }, -100)).toBe(0);
});

test("presented timestamps skip missed frames and invalidate old epochs across seek, loop and teardown", () => {
  let callback: VideoFrameRequestCallback;
  let repaint: FrameRequestCallback;
  const media = Object.assign(new EventTarget(), {
    currentTime: 0,
    paused: false,
    seeking: false,
    ended: false,
    requestVideoFrameCallback(fn: VideoFrameRequestCallback) {
      callback = fn;
      return 1;
    },
    cancelVideoFrameCallback() {},
  });
  const events: Sample[] = [];
  const stop = watch(
    media as unknown as HTMLVideoElement,
    clock,
    (s) => events.push(s),
    {
      requestAnimationFrame(fn) {
        repaint = fn;
        return 2;
      },
      cancelAnimationFrame() {},
    },
  );
  const present = (t: number, fn = callback) =>
    fn(50, { mediaTime: t } as VideoFrameCallbackMetadata);
  present(4);
  present(6);
  expect(events.map((s) => s.frame)).toEqual([0, 120, 180]);
  const stale = callback!;
  media.seeking = true;
  media.dispatchEvent(new Event("seeking"));
  media.currentTime = 11.99;
  media.seeking = false;
  media.dispatchEvent(new Event("seeked"));
  present(3, stale);
  const last = events.at(-1)!;
  expect(last.frame).toBe(359);
  present(0);
  expect(events.at(-1)!.epoch).toBeGreaterThan(last.epoch);
  media.currentTime = 2;
  repaint!(500);
  expect(events.at(-1)!.frame).toBe(60);
  media.paused = true;
  media.dispatchEvent(new Event("pause"));
  const before = events.length;
  stop();
  present(5);
  expect(events).toHaveLength(before);
});
