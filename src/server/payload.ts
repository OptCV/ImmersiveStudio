import { readdirSync, lstatSync } from "node:fs";
import { createHash } from "node:crypto";
import { manifestSchema } from "../core/manifest";
import { within, read, readJSON } from "./files";
export const videoLimit = 128 * 1024 * 1024;
export async function fingerprint(dir: string, path: string) {
  const file = within(dir, path);
  const info = lstatSync(file);
  if (!info.isFile() || info.size > videoLimit || !info.size)
    throw Error("Invalid payload size for " + path);
  const hash = createHash("sha256");
  for await (const chunk of Bun.file(file).stream()) hash.update(chunk);
  return { path, bytes: info.size, sha256: hash.digest("hex") };
}
export const members = ["video.mp4", "lighting.rgb", "poster.webp"] as const;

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
