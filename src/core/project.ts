import { z } from "zod";
import {
  campaignSchema,
  sceneSchema,
  lightingSchema,
  type Track,
} from "./schema";
import { smooth } from "./time";

function parse<T>(file: string, schema: z.ZodType<T>, input: unknown) {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const [key, index] = issue.path;
  let path = issue.path.join(".");
  if (typeof key === "string" && typeof index === "number") {
    const item = (input as Record<string, { id?: unknown }[]>)[key]?.[index];
    if (typeof item?.id === "string")
      path = item.id + " · " + issue.path.slice(2).join(".");
  }
  throw Error(file + " · " + path + " " + issue.message);
}
function unique<T extends { id: string }>(file: string, values: T[]) {
  const map = new Map<string, T>();
  for (const item of values) {
    if (map.has(item.id))
      throw Error(file + " · " + item.id + " · duplicate id");
    map.set(item.id, item);
  }
  return map;
}
function byId(a: { id: string }, b: { id: string }) {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function validateProject(
  source: unknown,
  scene: unknown,
  cues: unknown,
) {
  const campaign = parse("campaign.json", campaignSchema, source);
  const { elements } = parse(campaign.scene, sceneSchema, scene);
  const lighting = parse(campaign.lighting, lightingSchema, cues);
  const assets = unique("campaign.json", campaign.assets);
  const byElement = unique(campaign.scene, elements);
  if ((campaign.version === "1.1.0") !== !!campaign.product)
    throw Error("Use source version 1.1.0 only for interactive copies.");
  if (campaign.product) {
    const hero = byElement.get(campaign.product.target);
    if (
      hero?.role !== "subject" ||
      hero.kind !== "asset" ||
      hero.assetId !== "bottle" ||
      hero.fit !== "contain" ||
      hero.anchor[0] !== 0.5 ||
      hero.anchor[1] !== 1 ||
      campaign.fps !== 30 ||
      campaign.frameCount !== 360
    )
      throw Error(
        "3D requires the 360-frame hero slot with base-center anchor and contain fit.",
      );
  }
  const { frameCount } = campaign;
  const timing = timingChecks(campaign);
  const { marker, checkPeak, checkInterval } = timing;
  function resolve(where: string, track?: Track) {
    const seen = new Set<number>();
    return track
      ?.map(({ at, value, easing }) => {
        const time =
          typeof at === "number" ? at : marker(where, at.marker) + at.offset;
        if (time < 0 || time >= frameCount)
          throw Error(where + " invalid time " + time);
        if (seen.has(time)) throw Error(where + " duplicate time " + time);
        seen.add(time);
        return { time, value, easing };
      })
      .sort((a, b) => a.time - b.time);
  }
  const layers = elements
    .sort((a, b) => a.z - b.z || byId(a, b))
    .map((element) => {
      const where = campaign.scene + " · " + element.id + " · ";
      checkInterval(where, element.start, element.end ?? frameCount);
      if (
        "colorSlot" in element &&
        !Object.hasOwn(campaign.palette, element.colorSlot)
      )
        throw Error(where + "colorSlot missing " + element.colorSlot);
      if (element.kind === "asset") {
        const asset = assets.get(element.assetId);
        if (!asset) throw Error(where + "assetId missing " + element.assetId);
        const roles = {
          stoneStage: "background",
          goldDust: "atmosphere",
          perfumeBottle: "subject",
        };
        if (
          (asset.generator ? roles[asset.generator] : asset.usage) !==
          element.role
        )
          throw Error(where + "role incompatible with assetId");
        if (asset.generator === "goldDust" && !element.plane)
          throw Error(where + "plane missing");
      }
      if ("subjectId" in element) {
        const seen = new Set([element.id]);
        let target = byElement.get(element.subjectId);
        while (target && "subjectId" in target) {
          if (seen.has(target.id)) throw Error(where + "cyclic subjectId");
          seen.add(target.id);
          target = byElement.get(target.subjectId);
        }
        if (byElement.get(element.subjectId)?.role !== "subject")
          throw Error(
            where + "subjectId requires subject " + element.subjectId,
          );
      }
      return {
        element,
        peak: element.kind === "trail" ? checkPeak(where, element) : undefined,
        opacity: resolve(where + "tracks.opacity", element.tracks.opacity),
        progress: resolve(where + "tracks.progress", element.tracks.progress),
      };
    });
  validateLighting(campaign, lighting, timing);
  return { campaign, assets, layers, lighting };
}
export type Project = ReturnType<typeof validateProject>;
type ResolvedTrack = Project["layers"][number]["opacity"];
export function sample(track: ResolvedTrack, frame: number, fallback: number) {
  if (!track) return fallback;
  let left = track[0];
  if (frame <= left.time) return left.value;
  for (const right of track.slice(1)) {
    if (frame <= right.time) {
      const t = (frame - left.time) / (right.time - left.time);
      return (
        left.value +
        (right.value - left.value) *
          (right.easing === "smoothstep" ? smooth(t) : t)
      );
    }
    left = right;
  }
  return left.value;
}

type Timeline = Pick<
  z.infer<typeof campaignSchema>,
  "markers" | "frameCount" | "lighting"
>;
function timingChecks(campaign: Timeline) {
  const { markers, frameCount } = campaign;
  for (const [name, time] of Object.entries(markers)) {
    if (time >= frameCount)
      throw Error("campaign.json · markers." + name + " outside duration");
  }
  function marker(where: string, name: string) {
    if (!Object.hasOwn(markers, name))
      throw Error(where + " missing marker " + name);
    return markers[name];
  }
  function checkPeak(
    where: string,
    item: { peakMarker: string; attackFrames: number; releaseFrames: number },
  ) {
    const peak = marker(where + "peakMarker", item.peakMarker);
    if (peak - item.attackFrames < 0 || peak + item.releaseFrames > frameCount)
      throw Error(where + "attackFrames/releaseFrames outside duration");
    return peak;
  }
  function checkInterval(where: string, start: number, end: number) {
    if (start >= end || end > frameCount)
      throw Error(where + "start/end outside duration or empty");
  }
  return { marker, checkPeak, checkInterval };
}
export function validateLighting(
  campaign: Timeline,
  lighting: z.infer<typeof lightingSchema>,
  timing = timingChecks(campaign),
) {
  unique(campaign.lighting, lighting.cues);
  const { checkPeak, checkInterval } = timing;
  for (const cue of lighting.cues) {
    const where = campaign.lighting + " · " + cue.id + " · ";
    if (cue.target.from >= cue.target.to)
      throw Error(where + "target.from must precede to");
    if (cue.effect === "bloom") checkPeak(where, cue);
    else {
      checkInterval(where, cue.start, cue.end);
      if (
        cue.effect === "hold" &&
        cue.fadeInFrames + cue.fadeOutFrames > cue.end - cue.start
      )
        throw Error(where + "fadeInFrames/fadeOutFrames overlap");
    }
  }
  lighting.cues.sort((a, b) => a.priority - b.priority || byId(a, b));
}
