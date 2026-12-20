import { writeFileSync } from "node:fs";
import { fingerprint, members, verifyFiles } from "../server/payload";
export { fingerprint, verifyFiles };
import { join } from "node:path";
import { version } from "../../package.json";
import { manifestSchema } from "../core/manifest";
import type { Campaign, Lighting } from "../core/schema";
import { within } from "../server/store";
import { verifyVideo } from "./media";
import type { Run, Tools } from "./tools";

export async function seal(
  dir: string,
  id: string,
  c: Pick<
    Campaign,
    "canvas" | "fps" | "loop" | "frameCount" | "id" | "revision"
  >,
  light: Lighting,
  posterFrame: number,
) {
  const { width, height } = c.canvas,
    { fps, frameCount, loop } = c;
  const files = await Promise.all(
    members.map((path) => fingerprint(dir, path)),
  );
  const manifest = manifestSchema.parse({
    format: "immersive-ad",
    version: "1.0.0",
    mode: "prerendered",
    packageId: id,
    sourceId: c.id,
    sourceRevision: c.revision,
    builderVersion: version,
    video: {
      path: "video.mp4",
      codec: "h264",
      width,
      height,
      fps,
      frameCount,
      loop,
      firstPts: 0,
      color: "bt709-limited-yuv420p",
    },
    lighting: {
      path: "lighting.rgb",
      mode: light.mode,
      encoding: "rgb8",
      order: "frame-major-clockwise",
      layout: light.layout,
      frameCount,
      samplesPerFrame: 1,
    },
    poster: { path: "poster.webp", frame: posterFrame },
    files,
  });
  writeFileSync(
    join(dir, "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n",
    { flag: "wx" },
  );
  return manifest;
}
export async function inspect(run: Run, t: Tools, dir: string) {
  const manifest = await verifyFiles(dir);
  const timing = await verifyVideo(
    run,
    t,
    within(dir, "video.mp4"),
    manifest.video,
  );
  return { manifest, timing };
}
