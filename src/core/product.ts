import { z } from "zod";
import { smooth } from "./time";
export const maxModel = 10 * 1024 * 1024;
export const modelId = z.string().regex(/^glb-[0-9a-f]{32}$/);
const hash = z.string().regex(/^[0-9a-f]{64}$/);
export const modelAsset = z
  .strictObject({
    id: modelId,
    credit: z.string().trim().min(1).max(240),
    path: z.string(),
    still: z.string(),
    sha256: hash,
    stillHash: hash,
    triangles: z.int().min(1).max(100000),
    textureBytes: z
      .int()
      .min(0)
      .max(64 * 1024 * 1024),
    warnings: z.array(z.string().max(300)).max(32),
  })
  .refine(
    (a) =>
      a.path === "assets/" + a.id + ".glb" &&
      a.still === "assets/" + a.id + ".png",
    "Invalid model registry path",
  );
export type ModelAsset = z.infer<typeof modelAsset>;
export const productSchema = z
  .strictObject({
    version: z.literal(1),
    kind: z.literal("model3d"),
    target: z.literal("hero"),
    pivot: z.literal("base-center"),
    selected: z.enum(["gold", "blue"]),
    models: z.strictObject({ gold: modelAsset, blue: modelAsset }),
    orientation: z.number().min(-24).max(24),
    limit: z.number().min(0).max(24),
    turn: z.number().min(0).max(12),
  })
  .refine(
    (p) =>
      p.models.gold.id !== p.models.blue.id &&
      p.models.gold.textureBytes + p.models.blue.textureBytes <=
        64 * 1024 * 1024,
    "Choose two registered models within 64 MiB total decoded texture memory",
  );
export type Product = z.infer<typeof productSchema>;
export const defaults = { orientation: 0, limit: 24, turn: 6 };
export function yaw(
  product: Pick<Product, "limit" | "orientation" | "turn">,
  frame: number,
  lateral = 0,
) {
  const t =
    frame < 120
      ? smooth(frame / 120) - 1
      : frame < 180
        ? smooth((frame - 120) / 60)
        : frame < 255
          ? 1 - smooth((frame - 180) / 75)
          : -smooth((frame - 255) / 105);
  return Math.min(
    product.limit,
    Math.max(
      -product.limit,
      product.orientation + t * product.turn + 18 * lateral,
    ),
  );
}
