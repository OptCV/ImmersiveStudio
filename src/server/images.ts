import { PNG } from "pngjs";
import type { FileAsset } from "../core/schema";

export const maxUpload = 12 * 1024 * 1024;
const maxPixels = 16_000_000;

function bounds(
  { data, width, height }: ReturnType<typeof PNG.sync.read>,
  usage: FileAsset["usage"],
  original = false,
) {
  let left = width,
    right = -1,
    top = height,
    bottom = -1,
    transparent = false;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha < 8) {
        transparent = true;
        continue;
      }
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  if (right < left) throw Error("Image is completely transparent");
  if (usage === "background") return { width, height, data };
  if (original && usage === "subject" && !transparent)
    throw Error("Product needs a transparent PNG or WebP cutout");
  const w = right - left + 1,
    h = bottom - top + 1;
  const cropped = Buffer.alloc(w * h * 4);
  for (let row = 0; row < h; row++) {
    const offset = ((top + row) * width + left) * 4;
    data.copy(cropped, row * w * 4, offset, offset + w * 4);
  }
  return { width: w, height: h, data: cropped };
}

export async function prepareImage(
  bytes: Uint8Array,
  usage: FileAsset["usage"],
  mime: string,
) {
  if (!bytes.length || bytes.length > maxUpload)
    throw Error("Choose a nonempty image up to 12 MiB");
  const image = new Bun.Image(bytes, { maxPixels });
  const meta = await image.metadata().catch(() => null);
  if (
    !meta ||
    !["png", "jpeg", "webp"].includes(meta.format) ||
    mime !== "image/" + meta.format ||
    meta.width * meta.height > maxPixels ||
    Math.max(meta.width, meta.height) > 8192
  )
    throw Error(
      "Expected matching PNG, JPEG or WebP up to 16 MP and 8192 pixels per side",
    );
  const raw = await image
    .resize(2048, 2048, { fit: "inside", withoutEnlargement: true })
    .png()
    .buffer()
    .catch(() => null);
  if (!raw) throw Error("Cannot decode this image");
  const trimmed = bounds(PNG.sync.read(raw), usage, true);
  return {
    width: trimmed.width,
    height: trimmed.height,
    working: PNG.sync.write(trimmed),
  };
}
export function checkWorking(bytes: Buffer, asset: FileAsset) {
  // Bound allocations before parsing even a damaged working file.
  if (
    bytes.length < 33 ||
    bytes.readUInt32BE(16) !== asset.width ||
    bytes.readUInt32BE(20) !== asset.height
  )
    throw Error("Wrong image dimensions");
  const bitmap = PNG.sync.read(bytes);
  const rect = bounds(bitmap, asset.usage);
  if (rect.width !== asset.width || rect.height !== asset.height)
    throw Error("Invalid image bounds");
}
