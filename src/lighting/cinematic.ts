import { edges, type Cue, type Lighting } from "../core/schema";
import { smooth, envelope } from "../core/time";

export function zones(layout: Lighting["layout"]) {
  return edges.flatMap((edge, i) =>
    Array.from({ length: layout[i] }, (_, index) => ({
      edge,
      t: (index + 0.5) / layout[i],
    })),
  );
}
export function strength(
  cue: Cue,
  frame: number,
  markers: Record<string, number>,
) {
  if (cue.effect === "bloom")
    return envelope(
      frame,
      markers[cue.peakMarker],
      cue.attackFrames,
      cue.releaseFrames,
    );
  if (frame < cue.start || frame >= cue.end) return 0;
  if (cue.effect === "hold")
    return smooth(
      Math.min(
        (frame - cue.start) / cue.fadeInFrames,
        (cue.end - frame) / cue.fadeOutFrames,
      ),
    );
  const t = (frame - cue.start) / (cue.end - cue.start);
  return smooth(Math.min(t, 1 - t) * (cue.effect === "fade" ? 2 : 6));
}
function spatial(cue: Cue, frame: number, t: number) {
  const x = (t - cue.target.from) / (cue.target.to - cue.target.from);
  if (x < 0 || x > 1) return 0;
  if (cue.effect === "sweep")
    return smooth(
      1 - Math.abs(x - (frame - cue.start) / (cue.end - cue.start)) / 0.36,
    );
  return cue.effect === "bloom" ? smooth(Math.min(x, 1 - x) * 3.2) : 1;
}
export const linearChannel = Float64Array.from({ length: 256 }, (_, i) => {
  const x = i / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
});
function linear(hex: string) {
  return [1, 3, 5].map((i) => linearChannel[parseInt(hex.slice(i, i + 2), 16)]);
}
export function srgb(x: number) {
  return Math.round(
    255 *
      Math.min(
        1,
        Math.max(
          0,
          x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055,
        ),
      ),
  );
}
// Cues are already ordered by priority and ID at validation.
export function cinematic(
  light: Lighting,
  markers: Record<string, number>,
  frame: number,
  ambient?: Float64Array,
  gain = 1,
) {
  const base = linear(light.baseColor);
  const active = light.cues
    .map((cue) => ({
      cue,
      color: linear(cue.color),
      level: cue.intensity * strength(cue, frame, markers),
    }))
    .filter((a) => a.level > 0);
  const samples = zones(light.layout);
  const rgb = new Uint8Array(samples.length * 3);
  samples.forEach(({ edge, t }, index) => {
    const channels = ambient
      ? Array.from(ambient.subarray(index * 3, index * 3 + 3))
      : base.slice();
    for (const { cue, color, level } of active) {
      if (cue.target.edge !== "all" && cue.target.edge !== edge) continue;
      const weight = level * spatial(cue, frame, t);
      for (let c = 0; c < 3; c++)
        channels[c] += (color[c] - channels[c]) * weight;
    }
    rgb.set(
      channels.map((channel) => srgb(channel * gain)),
      index * 3,
    );
  });
  return rgb;
}
