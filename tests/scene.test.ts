import { expect, test } from "bun:test";
import campaign from "../examples/aurel/campaign.json";
import scene from "../examples/aurel/scene.json";
import lighting from "../examples/aurel/cues.json";
import { validateProject } from "../src/core/project";
import { evaluate } from "../src/core/evaluate";
import { atSeconds, playbackFrame } from "../src/core/time";
import { strength, zones, cinematic } from "../src/lighting/cinematic";
const reference = { campaign, scene, lighting };
const project = validateProject(campaign, scene, lighting);

test("frame 120 viewer travel is bounded, reversible and independent of source and time", () => {
  const before = JSON.stringify(project);
  const neutral = evaluate(project, 120);
  const view = (x: number, proximity = 0, present = true) =>
    evaluate(project, 120, { viewer: { x, proximity, present } });
  expect(view(0.5)).toEqual(neutral);
  expect(view(0, 1, false)).toEqual(neutral);
  for (const bad of [-0.1, 1.01, NaN, Infinity]) {
    expect(() => view(bad)).toThrow();
    expect(() => view(0, bad)).toThrow();
  }
  const left = view(0),
    right = view(1),
    near = view(1, 1);
  const op = (result: typeof neutral, id: string) =>
    result.operations.find((o) => o.element.id === id)!;
  expect(op(left, "environment").backdropShift).toBeCloseTo(0.04);
  expect(op(right, "environment").backdropShift).toBeCloseTo(-0.04);
  const delta = (id: string) =>
    op(right, id).particles![0].x - op(left, id).particles![0].x;
  expect(delta("motes-front")).toBeCloseTo(0.14);
  expect(delta("motes-back")).toBeCloseTo(-0.032);
  expect(op(left, "reflection").progress).toBeLessThan(
    op(right, "reflection").progress,
  );
  for (const id of ["wordmark", "hero", "base-shadow"])
    expect(op(left, id)).toEqual(op(right, id));
  expect(left.rgb).toEqual(right.rgb);
  expect(near.operations).toEqual(right.operations);
  expect(near.rgb.some((v, i) => v > right.rgb[i])).toBe(true);
  expect(
    near.rgb.every(
      (v, i) => v >= right.rgb[i] && v <= Math.min(255, right.rgb[i] + 26),
    ),
  ).toBe(true);
  expect(
    evaluate(project, 120, {
      viewer: { present: true, x: 1, proximity: 1 },
      hidden: ["environmentalLighting"],
    }).rgb.some(Boolean),
  ).toBe(false);
  expect(view(0)).toEqual(left);
  expect(evaluate(project, 120)).toEqual(neutral);
  expect(JSON.stringify(project)).toBe(before);
});

const failures: [string, (copy: typeof reference) => void, RegExp][] = [
  [
    "bad role",
    (p) => (p.scene.elements[0].role = "unknown"),
    /environment.*role/,
  ],
  [
    "duplicate element",
    (p) => p.scene.elements.push(p.scene.elements[0]),
    /environment.*duplicate/,
  ],
  [
    "missing asset",
    (p) => (p.scene.elements[3].assetId = "absent"),
    /hero.*assetId/,
  ],
  [
    "cyclic binding",
    (p) => {
      p.scene.elements[2].subjectId = "reflection";
      p.scene.elements[4].subjectId = "base-shadow";
    },
    /cyclic subjectId/,
  ],
  [
    "unknown subject",
    (p) => (p.scene.elements[4].subjectId = "absent"),
    /reflection.*subjectId/,
  ],
  [
    "missing marker",
    (p) => (p.lighting.cues[2].peakMarker = "absent"),
    /bottle-glint-wall.*peakMarker/,
  ],
  [
    "track marker",
    (p) => (p.campaign.markers = Object.create(null)),
    /reflection.*marker/,
  ],
  [
    "invalid time",
    (p) => (p.campaign.markers.glintExit = 360),
    /markers.glintExit/,
  ],
  [
    "duplicate time",
    (p) => (p.campaign.markers.glintExit = 150),
    /reflection.*duplicate time/,
  ],
  [
    "escaping path",
    (p) => (p.campaign.scene = "../scene.json"),
    /campaign.json.*scene/,
  ],
  ["unknown version", (p) => (p.campaign.version = "2.0.0"), /version/],
  [
    "untrusted generator",
    (p) => (p.campaign.assets[0].generator = "https://example.org"),
    /set.*generator/,
  ],
  [
    "unknown palette slot",
    (p) => (p.scene.elements[4].colorSlot = "missing"),
    /reflection.*colorSlot/,
  ],
  ["bad target", (p) => (p.lighting.cues[0].target.from = 1), /dawn.*target/],
  [
    "bad intensity",
    (p) => (p.lighting.cues[0].intensity = 2),
    /dawn.*intensity/,
  ],
  ["bad interval", (p) => (p.lighting.cues[0].end = 361), /dawn.*start/],
  [
    "duplicate asset",
    (p) => p.campaign.assets.push(p.campaign.assets[1]),
    /bottle.*duplicate/,
  ],
  [
    "unknown file",
    (p) => Object.assign(p.campaign.assets[0], { path: "C:/x.png" }),
    /set/,
  ],
];
for (const [name, change, error] of failures)
  test("reject " + name, () => {
    const input = structuredClone(reference);
    change(input);
    expect(() =>
      validateProject(input.campaign, input.scene, input.lighting),
    ).toThrow(error);
  });
test("direct, stepped and backward seeks agree, cycle exactly, seed affects dust alone", () => {
  const direct = evaluate(project, 120);
  let result;
  for (let f = 0; f <= 120; f++) result = evaluate(project, f);
  expect(result).toEqual(direct);
  evaluate(project, 345);
  expect(evaluate(project, 120)).toEqual(direct);
  expect(evaluate(project, 360)).toEqual(evaluate(project, 0));
  const changed = evaluate(
    validateProject({ ...campaign, seed: 0 }, scene, lighting),
    120,
  );
  expect(changed).not.toEqual(direct);
  for (const op of changed.operations)
    if (op.particles)
      op.particles = direct.operations.find(
        (x) => x.element.id === op.element.id,
      )?.particles;
  expect(changed).toEqual(direct);
  expect(direct.operations.map((x) => x.element.id)).toEqual(
    scene.elements.map((x) => x.id),
  );
});
test("inspection respects dependencies and leaves independent outputs intact", () => {
  const original = evaluate(project, 120);
  const noHero = evaluate(project, 120, { hidden: ["subject"] });
  expect(
    noHero.operations.some((o) => o.subject || o.element.id === "hero"),
  ).toBeFalse();
  expect(noHero.rgb).toEqual(original.rgb);
  const fx = evaluate(project, 120, { solo: "visualEffects" });
  expect(fx.operations.map((o) => o.subject?.element.id)).toEqual([
    "hero",
    "hero",
    "hero",
  ]);
  const dark = evaluate(project, 120, { hidden: ["environmentalLighting"] });
  expect(dark.operations).toEqual(original.operations);
  expect(dark.rgb.some(Boolean)).toBeFalse();
  expect(evaluate(project, 120, { solo: "subject" }).operations).toHaveLength(
    1,
  );
});
test("clock, compensation and monotonic playback", () => {
  expect([0, 4, 6, 11.99, 12].map((t) => atSeconds(t, campaign))).toEqual([
    0, 120, 180, 359, 0,
  ]);
  expect([100, -100].map((o) => atSeconds(6, campaign, o))).toEqual([183, 177]);
  expect(atSeconds(0, campaign, -100)).toBe(357);
  expect(atSeconds(0, { ...campaign, loop: false }, -100)).toBe(0);
  expect(playbackFrame(0, 132, 1204132, campaign)).toBe(120);
  expect(() => evaluate(project, 1.5)).toThrow();
});
test("glint endpoint, trail and right center bloom share a marker", () => {
  for (const peak of [180, 195]) {
    const p = validateProject(
      { ...campaign, markers: { glintExit: peak } },
      scene,
      lighting,
    );
    const bloom = p.lighting.cues.find((c) => c.effect === "bloom")!;
    const weights = Array.from({ length: 360 }, (_, f) =>
      strength(bloom, f, p.campaign.markers),
    );
    expect(weights.indexOf(1)).toBe(peak);
    expect(weights.filter((t) => t === 1)).toHaveLength(1);
    const { operations, rgb } = evaluate(p, peak);
    expect(operations[4]).toMatchObject({ opacity: 0, progress: 1 });
    expect(operations[5]).toMatchObject({ opacity: 1, progress: 1 });
    expect(evaluate(p, peak - 1).operations[4].opacity).toBeGreaterThan(0);
    expect(rgb.length).toBe(300);
    expect(rgb.slice(99, 102)).toEqual(rgb.slice(102, 105));
    expect(rgb[99]).toBeGreaterThan(rgb[0]);
    expect(rgb[99]).toBeGreaterThan(rgb[54]);
  }
  expect(
    zones(project.lighting.layout).findIndex((z) => z.edge === "right") * 3 +
      180 * 300,
  ).toBe(54054);
});
test("linear light mix, temporal envelopes, sweep direction and seam", () => {
  const {
    lighting: l,
    campaign: { markers },
  } = project;
  const rgb = (f: number) => cinematic(l, markers, f);
  expect(rgb(359)).toEqual(rgb(0));
  expect([...rgb(180).slice(99, 102)]).toEqual([196, 148, 89]);
  expect(rgb(30)[270]).toBeGreaterThan(rgb(30)[0]);
  expect(rgb(75)[9]).toBeGreaterThan(rgb(75)[42]);
  expect(rgb(135)[9]).toBeLessThan(rgb(135)[42]);
  expect(rgb(255)[0]).toBeGreaterThan(rgb(210)[0]);
  expect(rgb(255)[0]).toBe(rgb(255)[270]);
});
