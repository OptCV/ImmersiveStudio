import { atSeconds } from "../core/time";
import type { Manifest } from "../core/manifest";

export type Sample = {
  epoch: number;
  sequence: number;
  seconds: number;
  frame: number;
  paused: boolean;
  stalled: boolean;
};

export function watch(
  video: HTMLVideoElement,
  clock: Manifest["video"],
  emit: (sample: Sample) => void,
  scheduler: Pick<
    Window,
    "requestAnimationFrame" | "cancelAnimationFrame"
  > = window,
) {
  let epoch = 0,
    sequence = 0,
    callback = 0,
    repaint = 0,
    closed = false;
  let last = -1,
    lastPresented = -Infinity,
    changed = performance.now(),
    stalled = false;
  const supported =
    typeof video.requestVideoFrameCallback === "function" &&
    typeof video.cancelVideoFrameCallback === "function";

  function publish(seconds: number, force = false) {
    if (closed || video.seeking || !Number.isFinite(seconds)) return;
    const now = performance.now();
    if (seconds !== last) changed = now;
    const idle = !video.paused && now - changed > 750;
    if (!force && last === seconds && idle === stalled) return;
    if (last > seconds && clock.loop && last - seconds > 0.5 / clock.fps)
      epoch++;
    stalled = idle;
    last = seconds;
    const frame = video.ended
      ? clock.frameCount - 1
      : atSeconds(seconds, clock);
    emit({
      epoch,
      sequence: ++sequence,
      seconds: video.ended ? frame / clock.fps : seconds,
      frame,
      paused: video.paused,
      stalled,
    });
  }
  function request() {
    if (!supported || closed || video.paused || video.seeking) return;
    const token = epoch;
    callback = video.requestVideoFrameCallback((now, metadata) => {
      if (token !== epoch || closed) return;
      lastPresented = now;
      publish(metadata.mediaTime);
      request();
    });
  }
  function reset() {
    epoch++;
    if (callback) video.cancelVideoFrameCallback(callback);
    callback = 0;
    last = -1;
    lastPresented = -Infinity;
    changed = performance.now();
    publish(video.currentTime, true);
    request();
  }
  function tick(now: number) {
    if (closed) return;
    if (
      !video.paused &&
      !video.seeking &&
      now - lastPresented > Math.max(200, 2000 / clock.fps)
    ) {
      // An outstanding callback can belong to a frame already skipped.
      // Invalidate it as soon as we take over with currentTime.
      if (callback && Number.isFinite(lastPresented)) {
        video.cancelVideoFrameCallback(callback);
        epoch++;
        lastPresented = -Infinity;
        request();
      }
      const previous = epoch;
      publish(video.currentTime);
      if (previous !== epoch) {
        if (callback) video.cancelVideoFrameCallback(callback);
        request();
      }
    }
    repaint = scheduler.requestAnimationFrame(tick);
  }
  const events = ["seeking", "seeked", "playing", "pause", "ended"];
  events.forEach((name) => video.addEventListener(name, reset));
  reset();
  repaint = scheduler.requestAnimationFrame(tick);
  return () => {
    closed = true;
    epoch++;
    if (callback) video.cancelVideoFrameCallback(callback);
    scheduler.cancelAnimationFrame(repaint);
    events.forEach((name) => video.removeEventListener(name, reset));
  };
}
