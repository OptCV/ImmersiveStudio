import { PNG } from "pngjs";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Lighting, Campaign } from "../core/schema";
import { script, inBrowser } from "./capture";
import type { Run } from "./tools";
import type {} from "./sheet";
export function still(rgb: Uint8Array, width: number, height: number) {
  const data = Buffer.alloc(width * height * 4, 255);
  for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) {
    data[j] = rgb[i];
    data[j + 1] = rgb[i + 1];
    data[j + 2] = rgb[i + 2];
  }
  return PNG.sync.write({ data, width, height });
}
export async function proofs(
  run: Run,
  dir: string,
  doc: {
    campaign: Pick<
      Campaign,
      "title" | "revision" | "fps" | "canvas" | "frameCount"
    >;
    lighting: Lighting;
  },
  stills: Map<number, Buffer>,
  track: Uint8Array,
  posterFrame: number,
) {
  const {
    campaign: c,
    lighting: { layout, mode },
  } = doc;
  const stride = track.length / c.frameCount;
  const poster = await new Bun.Image(stills.get(posterFrame)!)
    .webp({ quality: 95 })
    .buffer();
  writeFileSync(join(dir, "package", "poster.webp"), poster);
  const frames = Array.from(stills, ([frame, data]) => ({
    frame,
    png: data.toString("base64"),
    rgb: Array.from(track.subarray(frame * stride, (frame + 1) * stride)),
  }));
  const input = {
    title: c.title,
    revision: c.revision,
    fps: c.fps,
    wide: c.canvas.width > c.canvas.height,
    mode,
    layout,
    frames,
  };
  const png = await inBrowser(run, await script("sheet"), (page) =>
    page.evaluate((data) => window.approval(data), input),
  );
  writeFileSync(
    join(dir, "proofs", "approval.png"),
    Buffer.from(png, "base64"),
  );
}
