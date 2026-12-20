import { z } from "zod";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { campaignSchema, lightingSchema, edges } from "../core/schema";
import { validateLighting } from "../core/project";
import { read, readJSON } from "../server/store";
import { fitSchema, videoLimit } from "./media";

const video = z.strictObject({
  id: z.literal("master"),
  path: z.literal("originals/master.mp4"),
  mediaType: z.literal("video/mp4"),
  credit: z.string().trim().min(1).max(240),
});
export const flatSchema = campaignSchema
  .omit({
    template: true,
    scene: true,
    palette: true,
    seed: true,
    product: true,
  })
  .extend({
    version: z.literal("1.0.0"),
    kind: z.literal("flattened"),
    fit: fitSchema,
    primaryVideo: z.literal("master"),
    assets: z.tuple([video]),
  });
export const flatOptions = z.strictObject({
  title: z.string().trim().min(1).max(160),
  credit: video.shape.credit,
  fit: fitSchema,
  orientation: z.enum(["portrait", "landscape"]),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  intensity: z.number().min(0).max(1),
  edge: z.enum([...edges, "all"]),
});
export type Import = {
  options: z.infer<typeof flatOptions>;
  bytes: Uint8Array;
};
export function checkMP4(bytes: Uint8Array) {
  if (
    bytes.byteLength > videoLimit ||
    bytes.length < 16 ||
    String.fromCharCode(...bytes.subarray(4, 8)) !== "ftyp"
  )
    throw Error("Select an MP4 up to 128 MiB.");
}
export function beginFlat(dir: string, { options, bytes }: Import) {
  checkMP4(bytes);
  const { title, credit, orientation, fit, color, intensity, edge } =
    flatOptions.parse(options);
  const wide = orientation === "landscape";
  mkdirSync(join(dir, "originals"), { recursive: true });
  writeFileSync(join(dir, "originals/master.mp4"), bytes, { flag: "wx" });
  const target = {
    width: wide ? 1920 : 1080,
    height: wide ? 1080 : 1920,
    fps: 30,
  };
  function save(
    frameCount: number,
    mode: z.infer<typeof lightingSchema.shape.mode> = "hybrid",
  ) {
    const campaign = flatSchema.parse({
      format: "immersive-source",
      version: "1.0.0",
      kind: "flattened",
      id: "f-" + crypto.randomUUID(),
      revision: 1,
      title,
      fit,
      primaryVideo: "master",
      assets: [
        {
          id: "master",
          path: "originals/master.mp4",
          mediaType: "video/mp4",
          credit,
        },
      ],
      canvas: {
        width: target.width,
        height: target.height,
        colorSpace: "srgb",
      },
      fps: 30,
      loop: true,
      frameCount,
      markers: {},
      lighting: "cues.json",
    });
    const lighting = lightingSchema.parse({
      role: "environmentalLighting",
      mode,
      layout: wide ? [32, 18, 32, 18] : [18, 32, 18, 32],
      baseColor: "#000000",
      sampleDepth: 0.04,
      cues: [
        {
          id: "wash",
          effect: "fade",
          start: 0,
          end: frameCount,
          color,
          intensity,
          priority: 1,
          target: { edge, from: 0, to: 1 },
        },
      ],
    });
    validateLighting(campaign, lighting);
    for (const [key, value] of [
      ["campaign", campaign],
      ["cues", lighting],
    ])
      writeFileSync(
        join(dir, key + ".json"),
        JSON.stringify(value, null, 2) + "\n",
        { flag: "wx" },
      );
    return { campaign, lighting };
  }
  return { target, fit, save };
}
export function loadFlat(dir: string) {
  const campaign = flatSchema.parse(readJSON(dir, "campaign.json"));
  const lighting = lightingSchema.parse(readJSON(dir, "cues.json"));
  validateLighting(campaign, lighting);
  checkMP4(read(dir, campaign.assets[0].path, videoLimit));
  return { campaign, lighting };
}
