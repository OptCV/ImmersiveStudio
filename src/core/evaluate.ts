import type { Asset, Element, Role } from "./schema";
import { type Project, sample } from "./project";
import { envelope, normalize, smooth } from "./time";
import { cinematic } from "../lighting/cinematic";

export type Inspection = {
  hidden?: readonly Role[];
  solo?: Role;
  hiddenIds?: readonly string[];
};
export type ViewerInput = { present: boolean; x: number; proximity: number };

function dust(
  seed: number,
  id: string,
  count: number,
  front: boolean,
  phase: number,
) {
  let state = seed;
  for (const char of id)
    state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  function random() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  return Array.from({ length: count }, () => {
    const angle = 2 * Math.PI * (random() + phase * (front ? 2 : 1));
    return {
      x: random() + Math.sin(angle) * (front ? 0.04 : 0.018),
      y: 0.215 + random() * 0.485 + Math.cos(angle) * 0.035,
      radius: (1 + random() ** 3 * 6) * (front ? 2.1 : 1),
      alpha: 0.65 + 0.35 * Math.sin(2 * angle),
    };
  });
}
export type Operation = {
  element: Element;
  asset?: Asset;
  subject?: {
    opacity: number;
    element: Extract<Element, { kind: "asset" }>;
    asset: Extract<Asset, { generator?: "perfumeBottle" | undefined }>;
  };
  particles?: ReturnType<typeof dust>;
  opacity: number;
  progress: number;
  color?: string;
};

export function evaluate(
  project: Project,
  requested: number,
  inspection: Inspection = {},
) {
  const { campaign, assets, layers, lighting } = project;
  const frame = normalize(requested, campaign);
  const { hidden = [], solo, hiddenIds = [] } = inspection;
  const enabled = (el: Element) =>
    el.visible &&
    el.start <= frame &&
    frame < (el.end ?? campaign.frameCount) &&
    !hidden.includes(el.role) &&
    !hiddenIds.includes(el.id);
  // Resolve dependencies before filtering draw operations, including effects-only solo.
  const subjects = new Map<string, NonNullable<Operation["subject"]>>();
  for (const { element, opacity } of layers) {
    if (
      element.kind === "asset" &&
      element.role === "subject" &&
      enabled(element)
    ) {
      const asset = assets.get(element.assetId);
      if (asset && (!asset.generator || asset.generator === "perfumeBottle"))
        subjects.set(element.id, {
          element,
          asset,
          opacity: sample(opacity, frame, element.opacity),
        });
    }
  }
  const operations: Operation[] = [];
  for (const { element, opacity, progress, peak } of layers) {
    if (!enabled(element) || (solo && solo !== element.role)) continue;
    const op: Operation = {
      element,
      opacity: sample(opacity, frame, element.opacity),
      progress: sample(progress, frame, 0),
    };
    if ("subjectId" in element) {
      op.subject = subjects.get(element.subjectId);
      if (!op.subject) continue;
      op.opacity *= op.subject.opacity;
    }
    if (element.kind === "asset") {
      op.asset = assets.get(element.assetId);
      if (op.asset?.generator === "goldDust") {
        const front = element.plane === "front";
        op.particles = dust(
          campaign.seed,
          element.id,
          front ? Math.ceil(op.asset.count / 4) : op.asset.count,
          front,
          frame / campaign.frameCount,
        );
      }
    }
    if ("colorSlot" in element) op.color = campaign.palette[element.colorSlot];
    if (element.kind === "trail" && peak !== undefined) {
      op.opacity *= envelope(
        frame,
        peak,
        element.attackFrames,
        element.releaseFrames,
      );
      op.progress = smooth(1 + (frame - peak) / element.attackFrames);
    }
    operations.push(op);
  }
  const on =
    !hidden.includes(lighting.role) && (!solo || solo === lighting.role);
  const rgb = on
    ? cinematic(lighting, campaign.markers, frame)
    : new Uint8Array(lighting.layout.reduce((a, b) => a + b) * 3);
  return { frame, operations, rgb };
}
