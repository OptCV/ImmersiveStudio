import type { Lighting } from "../core/schema";
import { cinematic, linearChannel } from "./cinematic";

type Rectangle = { width: number; height: number; x: number; y: number };
// Map pixel centers to non-overlapping intervals on each edge. Reverse bottom and left.
export function bands(
  { width: w, height: h, x, y }: Rectangle,
  layout: Lighting["layout"],
  depth: number,
) {
  const dx = Math.max(1, Math.round(w * depth)),
    dy = Math.max(1, Math.round(h * depth));
  return layout.flatMap((count, edge) => {
    const length = edge % 2 ? h : w;
    if (count > length)
      throw Error("Too many zones for active image dimensions");
    return Array.from({ length: count }, (_, index) => {
      const i = edge < 2 ? index : count - 1 - index;
      const a = Math.round((i * length) / count),
        b = Math.round(((i + 1) * length) / count);
      return edge % 2
        ? { x: edge === 1 ? x + w - dx : x, y: y + a, width: dx, height: b - a }
        : {
            x: x + a,
            y: edge === 2 ? y + h - dy : y,
            width: b - a,
            height: dy,
          };
    });
  });
}
// A one-sample trim at each end rejects isolated hot or dead pixels without lifting black.
export function sampleEdges(
  rgb: Uint8Array,
  width: number,
  areas: Rectangle[],
) {
  const out = new Float64Array(areas.length * 3);
  areas.forEach((r, index) => {
    const n = r.width * r.height;
    for (let c = 0; c < 3; c++) {
      let sum = 0,
        low = 1,
        high = 0;
      for (let row = r.y; row < r.y + r.height; row++) {
        const start = (row * width + r.x) * 3 + c;
        for (let i = start; i < start + 3 * r.width; i += 3) {
          const v = linearChannel[rgb[i]];
          sum += v;
          low = Math.min(low, v);
          high = Math.max(high, v);
        }
      }
      out[3 * index + c] = n > 2 ? (sum - low - high) / (n - 2) : sum / n;
    }
  });
  return out;
}
export function compile(
  light: Lighting,
  source: {
    markers: Record<string, number>;
    loop: boolean;
    frameCount: number;
  },
  samples: Float64Array[],
) {
  const { markers, loop, frameCount: n } = source;
  const stride = 3 * light.layout.reduce((a, b) => a + b, 0);
  const result = new Uint8Array(n * stride);
  const ambient =
    light.mode !== "cinematic" ? new Float64Array(stride) : undefined;
  if (
    ambient &&
    (samples.length !== n || samples.some((s) => s.length !== stride))
  )
    throw Error("Missing decoded lighting samples");
  const cues = light.mode === "ambient" ? { ...light, cues: [] } : light;
  for (let f = 0; f < n; f++) {
    if (ambient) {
      const before = samples[f === 0 ? (loop ? n - 1 : 0) : f - 1],
        after = samples[f === n - 1 ? (loop ? 0 : n - 1) : f + 1];
      for (let i = 0; i < stride; i++)
        ambient[i] = (before[i] + 2 * samples[f][i] + after[i]) / 4;
    }
    result.set(cinematic(cues, markers, f, ambient), stride * f);
  }
  return result;
}
