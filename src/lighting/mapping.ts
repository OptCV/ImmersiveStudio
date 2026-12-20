import { z } from "zod";
import type { Lighting } from "../core/schema";
import normal from "../../examples/profiles/virtual-100.json";
import reversed from "../../examples/profiles/reversed-200.json";

type Layout = Lighting["layout"];
const gain = z.number().min(0).max(4);
const edge = z.int().min(1).max(1024);
export const compensation = z.int().min(-2000).max(2000);
const mapping = {
  version: z.literal(1),
  id: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
  edgeCounts: z.tuple([edge, edge, edge, edge]),
  physicalZeroSlot: z.int().nonnegative(),
  direction: z.union([z.literal(-1), z.literal(1)]),
  brightnessCap: z.number().min(0).max(1),
  gains: z.tuple([gain, gain, gain]),
  offsetMs: compensation,
};
const profileFor = <T extends "simulator" | "ddp">(transport: T) =>
  z
    .strictObject({ ...mapping, transport: z.literal(transport) })
    .refine(
      (p) => p.physicalZeroSlot < total(p.edgeCounts),
      "LED zero is outside the layout",
    );
export const profileSchema = profileFor("simulator");
export const ddpProfile = profileFor("ddp");
export const deviceInfo = z.strictObject({
  profile: ddpProfile,
  loopback: z.boolean(),
  instance: z.uuid(),
});
export type DeviceInfo = z.infer<typeof deviceInfo>;
export type Profile = z.infer<typeof profileSchema> | DeviceInfo["profile"];
export const profiles = [
  profileSchema.parse(normal),
  profileSchema.parse(reversed),
];
export const settings = z.strictObject({
  profile: z.enum(["virtual-100", "reversed-200", "device"]),
  brightness: z.number().min(0).max(1),
  offsetMs: compensation,
  pattern: z.enum(["track", "corners", "travel"]),
  transport: z.enum(["normal", "slow", "failed"]),
});
export type Settings = z.infer<typeof settings>;
export function total(layout: Layout) {
  return layout.reduce((a, b) => a + b, 0);
}
export function slot(p: Profile, i: number) {
  const n = total(p.edgeCounts);
  return (p.physicalZeroSlot + p.direction * i + n) % n;
}

export function mapLEDs(
  rgb: Uint8Array,
  layout: Layout,
  p: Profile,
  brightness: number,
) {
  if (rgb.length !== 3 * total(layout) || !(brightness >= 0 && brightness <= 1))
    throw Error("Invalid RGB or brightness");
  const slots = new Float64Array(total(p.edgeCounts) * 3);
  let start = 0,
    dest = 0;
  for (let edge = 0; edge < 4; edge++) {
    const n = layout[edge],
      count = p.edgeCounts[edge];
    for (let i = 0; i < count; i++) {
      const x = Math.min(n - 1, Math.max(0, ((i + 0.5) * n) / count - 0.5));
      const a = Math.floor(x),
        b = Math.min(a + 1, n - 1);
      for (let k = 0; k < 3; k++) {
        const left = rgb[3 * (start + a) + k],
          right = rgb[3 * (start + b) + k];
        slots[dest++] = left + (right - left) * (x - a);
      }
    }
    start += n;
  }
  const output = new Uint8Array(slots.length);
  const limit = Math.floor(255 * p.brightnessCap);
  for (let i = 0; i < output.length / 3; i++) {
    const index = slot(p, i) * 3;
    for (let k = 0; k < 3; k++) {
      const value = Math.min(255, slots[index + k] * p.gains[k]);
      output[i * 3 + k] = Math.min(
        limit,
        Math.round(value * brightness * p.brightnessCap),
      );
    }
  }
  return output;
}

export function calibration(
  pattern: "corners" | "travel",
  layout: Layout,
  frame: number,
  count: number,
) {
  const n = total(layout);
  const rgb = new Uint8Array(n * 3);
  if (pattern === "travel") {
    const start = 3 * Math.floor((frame * n) / count);
    rgb.fill(255, start, start + 3);
  } else {
    let index = 0;
    layout.forEach((length, edge) => {
      const color = [
        [255, 0, 0],
        [0, 255, 0],
        [0, 0, 255],
        [255, 255, 255],
      ][edge];
      for (let i = 0; i < length; i++) rgb.set(color, 3 * index++);
    });
  }
  return rgb;
}
