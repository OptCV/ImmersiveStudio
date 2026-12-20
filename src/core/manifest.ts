import { z } from "zod";
import { campaignSchema, lightingSchema } from "./schema";
const c = campaignSchema.shape;
const payload = <T extends string>(path: T) =>
  z.strictObject({
    path: z.literal(path),
    bytes: z.int().positive(),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
  });
export const packageId = z.string().regex(/^ad-[a-f0-9]{32}$/);
export const manifestSchema = z
  .strictObject({
    format: z.literal("immersive-ad"),
    version: z.literal("1.0.0"),
    mode: z.literal("prerendered"),
    packageId,
    sourceId: c.id,
    sourceRevision: c.revision,
    builderVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
    video: z.strictObject({
      path: z.literal("video.mp4"),
      codec: z.literal("h264"),
      width: c.canvas.shape.width,
      height: c.canvas.shape.height,
      fps: c.fps,
      frameCount: c.frameCount,
      loop: c.loop,
      firstPts: z.literal(0),
      color: z.literal("bt709-limited-yuv420p"),
    }),
    lighting: z.strictObject({
      path: z.literal("lighting.rgb"),
      mode: lightingSchema.shape.mode,
      encoding: z.literal("rgb8"),
      order: z.literal("frame-major-clockwise"),
      layout: lightingSchema.shape.layout,
      frameCount: c.frameCount,
      samplesPerFrame: z.literal(1),
    }),
    poster: z.strictObject({
      path: z.literal("poster.webp"),
      frame: z.int().nonnegative(),
    }),
    files: z.tuple([
      payload("video.mp4"),
      payload("lighting.rgb"),
      payload("poster.webp"),
    ]),
  })
  .refine(
    (m) =>
      m.video.frameCount === m.lighting.frameCount &&
      m.poster.frame < m.video.frameCount &&
      m.files[1].bytes ===
        m.video.frameCount * 3 * m.lighting.layout.reduce((a, b) => a + b, 0),
    "Video, poster and lighting lengths disagree",
  );
export type Manifest = z.infer<typeof manifestSchema>;
