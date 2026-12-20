import { reference } from "../src/core/source";
export function miniature() {
  const doc = structuredClone(reference);
  Object.assign(doc.campaign, {
    canvas: { width: 180, height: 320, colorSpace: "srgb" },
    frameCount: 12,
    markers: { glintExit: 6 },
  });
  doc.scene.elements = doc.scene.elements.filter((el) =>
    ["hero", "environment", "edge-trail", "wordmark"].includes(el.id),
  );
  for (const el of doc.scene.elements) {
    el.start = 0;
    delete el.end;
    el.tracks = {};
    if (el.kind === "trail") {
      el.attackFrames = 3;
      el.releaseFrames = 3;
    }
  }
  doc.lighting.cues = doc.lighting.cues.filter((el) => el.effect === "bloom");
  for (const el of doc.lighting.cues)
    if (el.effect === "bloom") {
      el.attackFrames = 3;
      el.releaseFrames = 3;
    }
  return doc;
}
