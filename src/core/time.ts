import type { Campaign } from "./schema";
type Clock = Pick<Campaign, "frameCount" | "loop" | "fps">;
export function normalize(frame: number, { frameCount, loop }: Clock) {
  if (!Number.isSafeInteger(frame)) throw Error("Expected integer frame");
  return loop
    ? ((frame % frameCount) + frameCount) % frameCount
    : Math.min(frameCount - 1, Math.max(0, frame));
}
export function atSeconds(seconds: number, clock: Clock, offsetMs = 0) {
  return normalize(
    Math.floor((seconds + offsetMs / 1000) * clock.fps + 0.0001),
    clock,
  );
}
export function playbackFrame(
  startFrame: number,
  startMs: number,
  nowMs: number,
  clock: Clock,
) {
  return atSeconds(startFrame / clock.fps + (nowMs - startMs) / 1000, clock);
}
export function smooth(t: number) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}
export function envelope(
  frame: number,
  peak: number,
  attack: number,
  release: number,
) {
  return smooth(1 - Math.abs(frame - peak) / (frame < peak ? attack : release));
}
