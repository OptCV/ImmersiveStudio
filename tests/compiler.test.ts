import { expect, test } from "bun:test";
import { bands, sampleEdges, compile } from "../src/lighting/compiler";
import { reference } from "../src/core/source";
import { cinematic } from "../src/lighting/cinematic";
test("clockwise active-image bands exclude padding and reject hot pixels", () => {
  const areas = bands({ width: 10, height: 10, x: 1, y: 1 }, [2, 2, 2, 2], 0.1);
  expect(areas.map((r) => [r.x, r.y])).toEqual([
    [1, 1],
    [6, 1],
    [10, 1],
    [10, 6],
    [6, 10],
    [1, 10],
    [1, 6],
    [1, 1],
  ]);
  const frame = new Uint8Array(12 * 12 * 3).fill(255);
  for (let i = 1; i <= 10; i++)
    frame.fill(0, (12 * i + 1) * 3, (12 * i + 11) * 3);
  frame[42] = 255;
  expect(sampleEdges(frame, 12, areas).every((x) => x === 0)).toBe(true);
  for (let i = 1; i <= 10; i++) frame[(12 * i + 10) * 3] = 255;
  expect([...sampleEdges(frame, 12, areas)].filter(Boolean)).toEqual([1, 1]);
});
test("ambient smooths in linear light, clamps or wraps and hybrid preserves the authored peak", () => {
  const { campaign, lighting } = structuredClone(reference);
  lighting.mode = "ambient";
  const samples = [0, 0, 1].map((v) => new Float64Array(300).fill(v));
  const source = { ...campaign, frameCount: 3 };
  expect(compile(lighting, source, samples)[0]).toBe(137);
  expect(compile(lighting, { ...source, loop: false }, samples)[0]).toBe(0);
  lighting.mode = "cinematic";
  const track = compile(lighting, campaign, []);
  expect(track.length).toBe(108000);
  expect(track.slice(54000, 54300)).toEqual(
    cinematic(lighting, campaign.markers, 180),
  );
  lighting.mode = "hybrid";
  const black = Array.from({ length: 360 }, () => new Float64Array(300));
  const hybrid = compile(lighting, campaign, black);
  const center = (f: number) => hybrid[300 * f + 33 * 3];
  expect(center(180)).toBeGreaterThan(center(179));
  expect(center(180)).toBeGreaterThan(center(181));
  expect(hybrid).toEqual(compile(lighting, campaign, black));
});
