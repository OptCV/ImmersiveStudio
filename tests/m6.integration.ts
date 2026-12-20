import { test, expect } from "bun:test";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  readdirSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { PNG } from "pngjs";
import { validateDirectory } from "../src/server/cli";
import { runContext, preflight } from "../src/build/tools";
import { deliver, outputRoot } from "../src/build/delivery";
import { decode } from "../src/build/media";
import { inspect } from "../src/build/package";
import { prepare, capture } from "../src/build/capture";
import { strength } from "../src/lighting/cinematic";
import { digest } from "../src/server/glb";
import { validateProject } from "../src/core/project";
import { evaluate } from "../src/core/evaluate";

test("3D export probes, neutral transforms, cue, damaged copy, missing font and cancellation", async () => {
  const dir = resolve(process.env.M6_SOURCE!),
    pkg = resolve(process.env.M6_PACKAGE!),
    after = resolve(process.env.M6_AFTER!);
  const doc = await validateDirectory(dir);
  const asset = doc.campaign.product!.models.blue;
  expect(doc.campaign.product!.selected).toBe("blue");
  const run = runContext(),
    tools = preflight();
  const { timing } = await inspect(run, tools, pkg);
  expect(timing).toMatchObject({
    width: 1080,
    height: 1920,
    fps: 30,
    frameCount: 360,
  });
  const track = readFileSync(join(pkg, "lighting.rgb"));
  expect(track.length).toBe(108000);
  const cue = doc.lighting.cues.find((c) => c.id === "bottle-glint-wall")!;
  expect(cue.target.edge).toBe("right");
  expect(strength(cue, 180, doc.campaign.markers)).toBe(1);
  for (const n of [179, 181])
    expect(strength(cue, n, doc.campaign.markers)).toBeLessThan(1);
  const right = (n: number) =>
    track
      .subarray(n * 300 + 18 * 3, n * 300 + 50 * 3)
      .reduce((a, b) => a + b, 0);
  expect(right(180)).toBeGreaterThan(right(165));
  expect(right(180)).toBeGreaterThan(right(195));
  const project = validateProject(doc.campaign, doc.scene, doc.lighting);
  const direct = evaluate(project, 120);
  for (let i = 0; i < 120; i++) evaluate(project, i);
  expect(evaluate(project, 120)).toEqual(direct);
  const ids = direct.operations.map((op) => op.element.id);
  expect(ids.indexOf("motes-back")).toBeLessThan(ids.indexOf("hero"));
  expect(ids.indexOf("motes-front")).toBeGreaterThan(ids.indexOf("hero"));
  const probes = new Map<number, Buffer>();
  const frames = [0, 120, 165, 180, 255, 359];
  await decode(run, tools, join(pkg, "video.mp4"), timing, (i, rgb) => {
    if (frames.includes(i)) probes.set(i, Buffer.from(rgb));
  });
  await decode(run, tools, join(after, "video.mp4"), timing, (i, rgb) => {
    if (frames.includes(i)) expect(probes.get(i)!.equals(rgb)).toBe(true);
  });
  const first = probes.get(0)!,
    last = probes.get(359)!;
  let seam = 0;
  for (let i = 0; i < last.length; i++) seam += Math.abs(last[i] - first[i]);
  console.log(
    "Mean seam difference",
    seam / first.length,
    "Right sums",
    [165, 180, 195].map(right),
  );
  expect(seam / first.length).toBeLessThan(4);
  const input = await prepare(dir, doc);
  for (const i of frames) {
    await capture(
      run,
      input,
      async (png) => {
        const clean = PNG.sync.read(png).data;
        const decoded = probes.get(i)!;
        let delta = 0;
        for (let j = 0; j < decoded.length; j++)
          delta += Math.abs(decoded[j] - clean[j + Math.floor(j / 3)]);
        console.log("Clean to video MAE", i, delta / decoded.length);
        expect(delta / decoded.length).toBeLessThan(8);
        if (i === 120) writeFileSync("proofs/m6-clean.png", png);
      },
      i,
    );
  }
  const missing = await capture(
    run,
    { ...input, fonts: [] },
    async () => {},
    120,
  ).catch((e: unknown) => String(e));
  expect(missing).toContain("Missing Newsreader");
  const cancel = new AbortController();
  const result = await capture(runContext(cancel.signal), input, async () =>
    cancel.abort(),
  ).catch((e: unknown) => e);
  expect(cancel.signal.aborted).toBe(true);
  expect(result).toBe(cancel.signal.reason);
  const tmp = mkdtempSync(resolve("node_modules", "damaged-3d-"));
  try {
    const copy = join(tmp, "copy");
    cpSync(dir, copy, { recursive: true });
    // Use a new cache for the same revision. The interactive export pair may
    // have reused the encoded master, which cannot detect raster instability.
    const cold = await deliver(
      run,
      copy,
      "hybrid",
      outputRoot(join(tmp, "cold")),
    );
    for (const name of ["video.mp4", "lighting.rgb", "poster.webp"]) {
      expect(
        readFileSync(join(cold.dir, name)).equals(
          readFileSync(join(pkg, name)),
        ),
      ).toBe(true);
    }
    writeFileSync(join(copy, asset.path), Buffer.alloc(100));
    const root = outputRoot(tmp);
    const failure = await deliver(run, copy, "hybrid", root).catch(
      (e: unknown) => String(e),
    );
    expect(failure).toContain("integrity");
    expect(readdirSync(root)).toEqual([]);
    expect(digest(readFileSync(join(dir, asset.path)))).toBe(asset.sha256);
    await inspect(run, tools, pkg);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}, 150000);
