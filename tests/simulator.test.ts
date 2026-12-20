import { test, expect } from "bun:test";
import {
  calibration,
  mapLEDs,
  profileSchema,
  profiles,
  slot,
  settings,
} from "../src/lighting/mapping";
import { Simulator, update } from "../src/devices/simulator";
import { latest } from "../src/devices/latest";
import type { Manifest } from "../src/core/manifest";

const [normal, reverse] = profiles;
const layout = normal.edgeCounts;
const white = new Uint8Array(300).fill(255);
const triple = (rgb: Uint8Array, i: number) =>
  Array.from(rgb.subarray(3 * i, 3 * i + 3));

test("profile validation rejects bad counts, wiring, gains, destinations and settings", () => {
  for (const delta of [
    { version: 2 },
    { edgeCounts: [0, 32, 18, 32] },
    { direction: 0 },
    { physicalZeroSlot: 100 },
    { brightnessCap: 1.01 },
    { gains: [1, Infinity, 1] },
    { offsetMs: NaN },
    { destination: "invalid" },
    { transport: "udp" },
  ]) {
    expect(profileSchema.safeParse({ ...normal, ...delta }).success).toBe(
      false,
    );
  }
  expect(
    settings.safeParse({ ...message.settings, brightness: 1.1 }).success,
  ).toBe(false);
  expect(update.safeParse({ ...message, seconds: -1 }).success).toBe(false);
});

test("zone centers never interpolate across corners, reverse wiring reads canonical slot 199 first", () => {
  const colors = calibration("corners", layout, 0, 360);
  const a = mapLEDs(colors, layout, normal, 1);
  const b = mapLEDs(colors, layout, reverse, 1);
  expect(a.length).toBe(300);
  expect(b.length).toBe(600);
  expect(slot(reverse, 0)).toBe(199);
  expect(slot(reverse, 199)).toBe(0);
  for (const i of [0, 17, 18, 49, 50, 67, 68, 99]) {
    const expected =
      i < 18
        ? [63, 0, 0]
        : i < 50
          ? [0, 63, 0]
          : i < 68
            ? [0, 0, 63]
            : [63, 63, 63];
    expect(triple(a, i)).toEqual(expected);
    expect(triple(b, 199 - i * 2)).toEqual(expected);
    expect(triple(b, 198 - i * 2)).toEqual(expected);
  }
  const input = Uint8Array.from([
    0, 0, 0, 100, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255,
  ]);
  const resized = mapLEDs(
    input,
    [2, 1, 1, 1],
    { ...normal, brightnessCap: 1, edgeCounts: [4, 1, 1, 1] },
    1,
  );
  expect([0, 1, 2, 3].map((i) => resized[3 * i])).toEqual([0, 25, 75, 100]);
});
test("travel follows the perimeter in opposite wire orders with a hard cap and one gain pass", () => {
  for (const i of [0, 1, 17, 18, 49, 50, 67, 68, 99]) {
    const point = calibration("travel", layout, i, 100);
    const a = mapLEDs(point, layout, normal, 1),
      b = mapLEDs(point, layout, reverse, 1);
    expect(a.indexOf(Math.max(...a)) / 3).toBe(i);
    expect([198 - i * 2, 199 - i * 2]).toContain(b.indexOf(Math.max(...b)) / 3);
  }
  expect(Math.max(...mapLEDs(white, layout, reverse, 1))).toBe(63);
  expect(
    triple(mapLEDs(white, layout, { ...normal, gains: [0.5, 0, 2] }, 0.5), 0),
  ).toEqual([16, 0, 32]);
  expect(white.every((v) => v === 255)).toBe(true);
});

const manifest: Pick<Manifest, "video" | "lighting"> = {
  video: {
    path: "video.mp4",
    codec: "h264",
    fps: 30,
    frameCount: 360,
    loop: true,
    width: 1080,
    height: 1920,
    firstPts: 0,
    color: "bt709-limited-yuv420p",
  },
  lighting: {
    path: "lighting.rgb",
    mode: "hybrid",
    layout,
    frameCount: 360,
    samplesPerFrame: 1,
    encoding: "rgb8",
    order: "frame-major-clockwise",
  },
};
const message = update.parse({
  epoch: 2,
  sequence: 5,
  seconds: 6,
  idle: false,
  settings: {
    profile: "virtual-100",
    brightness: 1,
    offsetMs: 100,
    pattern: "track",
    transport: "normal",
  },
});
test("receiver resamples the same immutable track, drops stale messages, blacks out on idle, failure, timeout and stop", () => {
  const bytes = new Uint8Array(108000).fill(255);
  const receiver = new Simulator(manifest, bytes);
  expect(receiver.receive(message, 10)?.frame).toBe(183);
  expect(receiver.receive(message, 11)).toBeUndefined();
  expect(
    receiver.receive({ ...message, epoch: 1, sequence: 100 }, 12),
  ).toBeUndefined();
  expect(receiver.receive({ ...message, sequence: 4 }, 13)).toBeUndefined();
  expect(receiver.output(100).length).toBe(300);
  expect(receiver.output(1509)[0]).toBe(63);
  expect(receiver.output(1510)[0]).toBe(0);
  const next = {
    ...message,
    epoch: 3,
    sequence: 1,
    settings: {
      ...message.settings,
      offsetMs: -100,
      profile: "reversed-200" as const,
    },
  };
  expect(receiver.receive(next, 1600)?.frame).toBe(177);
  expect(receiver.output(1600).length).toBe(600);
  expect(
    receiver
      .receive({ ...next, sequence: 2, idle: true }, 1610)
      ?.bytes.some(Boolean),
  ).toBe(false);
  expect(
    receiver
      .receive(
        {
          ...next,
          sequence: 3,
          settings: { ...next.settings, transport: "failed" },
        },
        1620,
      )
      ?.bytes.some(Boolean),
  ).toBe(false);
  expect(
    receiver.receive({ ...next, sequence: 4 }, 1630)?.bytes.some(Boolean),
  ).toBe(true);
  receiver.stop();
  expect(receiver.output(1631).some(Boolean)).toBe(false);
  expect(receiver.receive({ ...next, epoch: 99 }, 1640)).toBeUndefined();
  expect(bytes.every((x) => x === 255)).toBe(true);
});
test("slow transport has one in flight and only the latest pending sample, stop suppresses a late completion", async () => {
  let release!: () => void;
  const sent: number[] = [],
    received: number[] = [];
  const q = latest<number, void>(
    (n) => {
      sent.push(n);
      return new Promise((resolve) => {
        release = resolve;
      });
    },
    (n) => received.push(n),
    () => {
      throw Error("Unexpected failure");
    },
  );
  for (let n = 0; n < 1000; n++) q.submit(n);
  expect(sent).toEqual([0]);
  release();
  await Bun.sleep(1);
  expect(sent).toEqual([0, 999]);
  q.stop();
  release();
  q.submit(1000);
  await Bun.sleep(1);
  expect(received).toEqual([0]);
  expect(sent).toEqual([0, 999]);
});
