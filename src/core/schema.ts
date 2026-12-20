import { z } from "zod";
import { productSchema } from "./product";

const id = z.string().regex(/^[a-z][a-zA-Z0-9-]{0,63}$/);
const unit = z.number().min(0).max(1);
const size = z.number().positive().max(8);
const coord = z.number().min(-4).max(4);
const hex = z.string().regex(/^#[a-fA-F0-9]{6}$/);
const frame = z.int().nonnegative();
const duration = z.int().positive();
export const imageId = z.string().regex(/^img-[a-f0-9]{32}$/);
export const fileAsset = z
  .strictObject({
    id: imageId,
    generator: z.undefined().optional(),
    usage: z.enum(["subject", "background", "branding"]),
    path: z.string(),
    original: z.string(),
    mediaType: z.enum(["image/png", "image/jpeg", "image/webp"]),
    credit: z.string().trim().min(1).max(240),
    width: duration.max(2048),
    height: duration.max(2048),
  })
  .refine(
    (a) =>
      a.path === "assets/" + a.id + ".png" &&
      a.original === "originals/" + a.id + "." + a.mediaType.slice(6),
    "Invalid local image path",
  );
export type FileAsset = z.infer<typeof fileAsset>;
const asset = z.discriminatedUnion("generator", [
  fileAsset,
  z.strictObject({ id, generator: z.literal("stoneStage"), overscan: unit }),
  z.strictObject({
    id,
    generator: z.literal("perfumeBottle"),
    shape: z.enum(["faceted", "round"]),
  }),
  z.strictObject({
    id,
    generator: z.literal("goldDust"),
    count: duration.max(512),
  }),
]);
export const campaignSchema = z.strictObject({
  format: z.literal("immersive-source"),
  version: z.enum(["1.0.0", "1.1.0"]),
  product: productSchema.optional(),
  id: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
  revision: duration,
  title: z.string().min(1).max(160),
  template: z.strictObject({
    id: z.literal("fragrance-window"),
    version: z.literal(1),
  }),
  kind: z.literal("layered"),
  canvas: z.strictObject({
    width: duration.max(4096).multipleOf(2),
    height: duration.max(4096).multipleOf(2),
    colorSpace: z.literal("srgb"),
  }),
  fps: duration.max(120),
  frameCount: duration.max(36000),
  loop: z.boolean(),
  seed: z.uint32(),
  markers: z.record(id, frame),
  scene: z.literal("scene.json"),
  lighting: z.literal("cues.json"),
  palette: z
    .object({ back: hex, glass: hex, metal: hex, light: hex, type: hex })
    .catchall(hex),
  assets: z.array(asset).max(128),
});
const track = z
  .array(
    z.strictObject({
      at: z.union([frame, z.strictObject({ marker: id, offset: z.int() })]),
      value: unit,
      easing: z.enum(["linear", "smoothstep"]).default("linear"),
    }),
  )
  .min(1)
  .max(256);
const common = {
  id,
  z: z.number(),
  visible: z.boolean(),
  start: frame.default(0),
  end: duration.optional(),
  anchor: z.tuple([unit, unit]).default([0.5, 0.5]),
  position: z.tuple([coord, coord]).default([0.5, 0.5]),
  box: z.tuple([size, size]).default([1, 1]),
  scale: size.default(1),
  rotation: z.number().min(-360).max(360).default(0),
  opacity: unit.default(1),
  tracks: z
    .strictObject({ opacity: track.optional(), progress: track.optional() })
    .default({}),
};
const fx = { ...common, role: z.literal("visualEffects"), subjectId: id };
const peak = {
  peakMarker: id,
  attackFrames: duration,
  releaseFrames: duration,
};
const element = z.discriminatedUnion("kind", [
  z.strictObject({
    ...common,
    role: z.enum(["background", "subject", "atmosphere", "branding"]),
    kind: z.literal("asset"),
    assetId: id,
    fit: z.enum(["contain", "cover"]).default("contain"),
    plane: z.enum(["front", "back"]).optional(),
  }),
  z.strictObject({
    ...fx,
    kind: z.literal("shadow"),
    binding: z.literal("anchor"),
  }),
  z.strictObject({
    ...fx,
    kind: z.literal("glint"),
    binding: z.literal("alpha"),
    colorSlot: id,
  }),
  z.strictObject({
    ...fx,
    ...peak,
    kind: z.literal("trail"),
    binding: z.literal("anchor"),
    edge: z.literal("right"),
    colorSlot: id,
  }),
  z.strictObject({
    ...common,
    role: z.literal("branding"),
    kind: z.literal("text"),
    colorSlot: id,
    content: z.string().min(1).max(256),
    fontSize: unit.positive(),
  }),
]);
export const sceneSchema = z.strictObject({
  elements: z.array(element).max(128),
});
export const edges = ["top", "right", "bottom", "left"] as const;
const base = {
  id,
  color: hex,
  intensity: unit,
  priority: z.int(),
  blend: z.literal("mix").default("mix"),
  easing: z.literal("smoothstep").default("smoothstep"),
  target: z.strictObject({
    edge: z.enum([...edges, "all"]),
    from: unit,
    to: unit,
  }),
};
const interval = { ...base, start: frame, end: duration };
const cue = z.discriminatedUnion("effect", [
  z.strictObject({ ...interval, effect: z.literal("fade") }),
  z.strictObject({ ...interval, effect: z.literal("sweep") }),
  z.strictObject({ ...base, ...peak, effect: z.literal("bloom") }),
  z.strictObject({
    ...interval,
    effect: z.literal("hold"),
    fadeInFrames: duration,
    fadeOutFrames: duration,
  }),
]);
const count = duration.max(512);
export const lightingSchema = z.strictObject({
  role: z.literal("environmentalLighting"),
  mode: z.enum(["ambient", "cinematic", "hybrid"]),
  layout: z.tuple([count, count, count, count]),
  baseColor: hex,
  sampleDepth: unit.positive(),
  cues: z.array(cue).max(128),
});
export type Campaign = z.infer<typeof campaignSchema>;
export type Asset = z.infer<typeof asset>;
export type Element = z.infer<typeof element>;
export type Lighting = z.infer<typeof lightingSchema>;
export type Cue = z.infer<typeof cue>;
export type Role = Element["role"] | Lighting["role"];
export type Track = z.infer<typeof track>;
