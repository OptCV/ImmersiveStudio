import { readdirSync, lstatSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { version } from "../../package.json";
import { manifestSchema } from "../core/manifest";
import type { Campaign, Lighting } from "../core/schema";
import { within, readJSON, read } from "../server/store";
import { verifyVideo, videoLimit } from "./media";
import type { Run, Tools } from "./tools";

export async function fingerprint(dir: string, path: string) {
  const file = within(dir, path);
  const info = lstatSync(file);
  if (!info.isFile() || info.size > videoLimit || !info.size)
    throw Error("Invalid payload size for " + path);
  const hash = createHash("sha256");
  for await (const chunk of Bun.file(file).stream()) hash.update(chunk);
  return { path, bytes: info.size, sha256: hash.digest("hex") };
}
const members = ["video.mp4", "lighting.rgb", "poster.webp"];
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
export async function verifyFiles(dir: string) {
  const names = readdirSync(dir);
  if (
    names.length !== 4 ||
    ![...members, "manifest.json"].every((name) => names.includes(name))
  )
    throw Error("Expected exactly four playback members");
  const manifest = manifestSchema.parse(readJSON(dir, "manifest.json"));
  for (const expected of manifest.files) {
    const actual = await fingerprint(dir, expected.path);
    if (expected.bytes !== actual.bytes || expected.sha256 !== actual.sha256)
      throw Error("Integrity failure in " + expected.path);
  }
  const poster = new Bun.Image(read(dir, "poster.webp", 24 * 1024 * 1024), {
    maxPixels: 8500000,
  });
  const info = await poster.metadata();
  if (
    info.format !== "webp" ||
    info.width !== manifest.video.width ||
    info.height !== manifest.video.height
  )
    throw Error("Invalid poster");
  await poster.resize(1, 1).png().buffer();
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
