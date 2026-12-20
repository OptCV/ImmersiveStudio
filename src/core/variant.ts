import type { Variant } from "./interaction";
import type { Source } from "./source";
import { setLight } from "./source";
import warm from "../../examples/briefs/golden-hour.json";
import cool from "../../examples/briefs/blue-hour.json";
export function defaultVariant(doc: Source): Variant {
  if (doc.campaign.product) return doc.campaign.product.selected;
  return doc.campaign.assets.some(
    (a) => a.generator === "perfumeBottle" && a.shape === "round",
  )
    ? "blue"
    : "gold";
}
export function applyVariant(doc: Source, key: Variant) {
  if (doc.campaign.product) doc.campaign.product.selected = key;
  const brief = key === "gold" ? warm : cool;
  doc.campaign.palette = { ...doc.campaign.palette, ...brief.palette };
  for (const a of doc.campaign.assets)
    if (a.generator === "perfumeBottle")
      a.shape = key === "gold" ? "faceted" : "round";
  for (const el of doc.scene.elements)
    if (el.kind === "text" && (el.id === "headline" || el.id === "cta"))
      el.content = brief[el.id];
  setLight(doc, brief.lightIntensity);
}
