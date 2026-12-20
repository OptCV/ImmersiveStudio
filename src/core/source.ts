import { z } from "zod";
import campaign from "../../examples/aurel/campaign.json";
import scene from "../../examples/aurel/scene.json";
import lighting from "../../examples/aurel/cues.json";
import { validateProject } from "./project";
import {
  campaignSchema,
  type Campaign,
  type Element,
  type Lighting,
  type FileAsset,
} from "./schema";

export type Source = {
  campaign: Campaign;
  scene: { elements: Element[] };
  lighting: Lighting;
};
export const reference = normalize({ campaign, scene, lighting });
export function files(source: Source) {
  return source.campaign.assets.filter(
    (asset): asset is FileAsset => !asset.generator,
  );
}
export function normalize(input: unknown): Source {
  const parts = z
    .strictObject({
      campaign: z.unknown(),
      scene: z.unknown(),
      lighting: z.unknown(),
    })
    .parse(input);
  const parsed = validateProject(parts.campaign, parts.scene, parts.lighting);
  return {
    campaign: parsed.campaign,
    scene: { elements: parsed.layers.map((l) => l.element) },
    lighting: parsed.lighting,
  };
}

// The editor supports this fixed template. The general v1 reader remains independent.
export function editable(input: unknown) {
  const doc = normalize(input);
  const { campaign: c, scene: s, lighting: l } = doc;
  const marker = c.markers.glintExit;
  if (
    !Number.isInteger(marker) ||
    marker < 151 ||
    marker > 299 ||
    c.frameCount !== 360 ||
    c.fps !== 30 ||
    !c.title.trim()
  )
    throw Error("Invalid fragrance timing or title");
  if (!(
    (c.canvas.width === 1080 && c.canvas.height === 1920) ||
    (c.canvas.width === 1920 && c.canvas.height === 1080)
  ))
    throw Error("Use a portrait or landscape canvas");
  for (const e of reference.scene.elements) {
    const actual = s.elements.find((a) => a.id === e.id);
    if (
      !actual ||
      actual.role !== e.role ||
      (actual.kind !== e.kind &&
        !(e.id === "wordmark" && actual.kind === "asset"))
    )
      throw Error("Missing or incompatible element " + e.id);
  }
  if (
    s.elements.length !== reference.scene.elements.length ||
    l.cues.length !== lighting.cues.length ||
    lighting.cues.some(
      (cue) => !l.cues.some((x) => x.id === cue.id && x.effect === cue.effect),
    )
  )
    throw Error("Unexpected template structure");
  if (
    files(doc).length > 3 ||
    files(doc).some(
      (a) => !s.elements.some((e) => e.kind === "asset" && e.assetId === a.id),
    )
  )
    throw Error("Unused image in registry");
  for (const a of campaign.assets)
    if (
      !c.assets.some(
        (item) => item.id === a.id && item.generator === a.generator,
      )
    )
      throw Error("Missing template asset " + a.id);
  return doc;
}

export const briefSchema = z.strictObject({
  template: campaignSchema.shape.template,
  id: campaignSchema.shape.id,
  title: z.string().trim().min(1).max(160),
  artwork: z.enum(["faceted", "round"]),
  wordmark: z.string().trim().min(1).max(256),
  aspect: z.enum(["portrait", "landscape"]).optional(),
  headline: z.string().trim().min(1).max(256),
  cta: z.string().trim().min(1).max(256),
  palette: campaignSchema.shape.palette,
  lightIntensity: z.number().min(0).max(1),
  glintExit: z.int().min(151).max(299),
});
export function setLight(doc: Source, intensity: number) {
  const tint = doc.campaign.palette.light;
  for (const cue of doc.lighting.cues) {
    cue.color = tint;
    const warm = lighting.cues.find((item) => item.id === cue.id)!;
    cue.intensity = Number(((warm.intensity * intensity) / 0.55).toFixed(6));
  }
  doc.lighting.baseColor =
    "#" +
    [22, 11, 8]
      .map((n, i) => {
        const channel = (hex: string) =>
          parseInt(hex.slice(i * 2 + 1, i * 2 + 3), 16);
        return Math.round((n * channel(tint)) / channel(campaign.palette.light))
          .toString(16)
          .padStart(2, "0");
      })
      .join("")
      .toUpperCase();
}
export function fromBrief(input: unknown) {
  const brief = briefSchema.parse(input);
  const doc = structuredClone(reference);
  const c = doc.campaign;
  c.id = brief.id;
  c.title = brief.title;
  c.palette = brief.palette;
  c.markers.glintExit = brief.glintExit;
  for (const asset of c.assets)
    if (asset.generator === "perfumeBottle") asset.shape = brief.artwork;
  for (const el of doc.scene.elements)
    if (el.kind === "text") {
      el.content =
        el.id === "headline"
          ? brief.headline
          : el.id === "wordmark"
            ? brief.wordmark
            : brief.cta;
    }
  setLight(doc, brief.lightIntensity);
  if (brief.aspect === "landscape") setAspect(doc, true);
  return editable(doc);
}

// Keep manual position and size offsets relative to each template arrangement.
export function setAspect(doc: Source, wide: boolean) {
  const canvas = doc.campaign.canvas;
  if (canvas.width > canvas.height === wide) return;
  Object.assign(
    canvas,
    wide ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 },
  );
  doc.lighting.layout = wide ? [32, 18, 32, 18] : [18, 32, 18, 32];
  const offsets: Record<string, [number, number, number]> = {
    hero: [0.17, 0, 1],
    wordmark: [-0.23, 0.19, 1.35],
    headline: [-0.23, -0.322, 1.75],
    cta: [-0.23, -0.29, 1.6],
  };
  for (const el of doc.scene.elements) {
    const delta = offsets[el.id];
    if (!delta) continue;
    const [x, y, scale] = delta;
    const sign = wide ? 1 : -1;
    el.position = [el.position[0] + x * sign, el.position[1] + y * sign].map(
      (n) => Number(n.toFixed(6)),
    ) as [number, number];
    if (el.id === "hero") el.box = wide ? [0.32, 0.56] : [0.52, 0.48];
    if (el.id === "wordmark" && el.kind === "asset")
      el.box = wide ? [0.3, 0.12] : [0.65, 0.12];
    if (el.kind === "text")
      el.fontSize = Number((el.fontSize * scale ** sign).toFixed(6));
  }
}

export function bindImage(
  doc: Source,
  usage: FileAsset["usage"],
  asset?: FileAsset,
) {
  const id =
    usage === "subject"
      ? "hero"
      : usage === "branding"
        ? "wordmark"
        : "environment";
  const index = doc.scene.elements.findIndex((e) => e.id === id);
  const element = doc.scene.elements[index];
  doc.campaign.assets = doc.campaign.assets.filter(
    (a) => a.generator || a.usage !== usage,
  );
  if (asset) doc.campaign.assets.push(asset);
  if (element.kind === "asset" && usage !== "branding")
    element.assetId = asset?.id ?? (usage === "subject" ? "bottle" : "set");
  if (usage === "branding") {
    const original = reference.scene.elements.find((e) => e.id === id)!;
    const {
      visible,
      start,
      anchor,
      position,
      scale,
      rotation,
      opacity,
      tracks,
      z,
    } = element;
    const wide = doc.campaign.canvas.width > doc.campaign.canvas.height;
    doc.scene.elements[index] = asset
      ? {
          id,
          kind: "asset",
          role: "branding",
          assetId: asset.id,
          fit: "contain",
          box: [wide ? 0.3 : 0.65, 0.12],
          visible,
          start,
          anchor,
          position,
          scale,
          rotation,
          opacity,
          tracks,
          z,
        }
      : { ...structuredClone(original), position };
  }
}
