import {
  mkdirSync,
  renameSync,
  rmSync,
  writeFileSync,
  copyFileSync,
  existsSync,
  realpathSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { z } from "zod";
import { lightingSchema } from "../core/schema";
import { packageId } from "../core/manifest";
import { bands, compile, sampleEdges } from "../lighting/compiler";
import { within, readJSON } from "../server/store";
import { validateDirectory } from "../server/cli";
import { beginFlat, loadFlat, type Import } from "./flat";
import { capture, prepare, renderer } from "./capture";
import { encode, verifyVideo, normalizeVideo, encoding, decode } from "./media";
import { verifyFiles, inspect, seal, fingerprint } from "./package";
import { proofs, still } from "./proofs";
import { preflight, type Tools, type Run } from "./tools";

export const modeSchema = lightingSchema.shape.mode;
type Mode = z.infer<typeof modeSchema>;
const id = () => "ad-" + crypto.randomUUID().replaceAll("-", "");
export function outputRoot(base = process.env.STUDIO_WORKSPACE || "workspace") {
  mkdirSync(base, { recursive: true });
  const root = within(resolve(base), "exports");
  mkdirSync(root, { recursive: true });
  return realpathSync(root);
}
function localDir(root: string, name: string) {
  const path = within(root, name);
  mkdirSync(path);
  return path;
}
const cacheEntry = z.strictObject({
  id: packageId,
  hash: z.string(),
  area: z.strictObject({
    x: z.int().nonnegative(),
    y: z.int().nonnegative(),
    width: z.int().positive(),
    height: z.int().positive(),
  }),
  warnings: z.array(z.string()),
});
async function reuse(
  run: Run,
  tools: Tools,
  root: string,
  key: string,
  video: string,
) {
  if (!existsSync(within(root, key))) return;
  try {
    const entry = cacheEntry.parse(readJSON(root, key));
    const dir = within(root, entry.id, "package");
    const previous = await verifyFiles(dir);
    if (
      previous.packageId !== entry.id ||
      previous.files[0].sha256 !== entry.hash
    )
      return;
    await verifyVideo(run, tools, within(dir, "video.mp4"), previous.video);
    copyFileSync(within(dir, "video.mp4"), video);
    for (const item of entry.warnings) run.warnings.add(item);
    run.report("Reusing verified video", 1, 1);
    return entry.area;
  } catch {
    run.signal.throwIfAborted();
    run.warnings.add("Prior video unavailable. Rendering a fresh copy.");
  }
}
function visualKey(tools: Tools, ...data: unknown[]) {
  return (
    "visual-" +
    createHash("sha256")
      .update(JSON.stringify([2, tools.versions, encoding, renderer, ...data]))
      .digest("hex") +
    ".json"
  );
}
async function render(
  run: Run,
  tools: Tools,
  root: string,
  stage: string,
  video: string,
  input: string | Import,
  mode?: Mode,
) {
  if (typeof input !== "string") {
    const dir = localDir(stage, "source");
    const flat = beginFlat(dir, input);
    const key = visualKey(
      tools,
      "flat",
      flat.target,
      flat.fit,
      await fingerprint(dir, "originals/master.mp4"),
    );
    const cached = await reuse(run, tools, root, key, video);
    const { timing, area } = cached
      ? {
          timing: await verifyVideo(run, tools, video, flat.target),
          area: cached,
        }
      : await normalizeVideo(
          run,
          tools,
          join(dir, "originals/master.mp4"),
          video,
          flat.target,
          flat.fit,
        );
    return { doc: flat.save(timing.frameCount, mode), area, key };
  }
  const dir = realpathSync(input);
  const flat =
    z.object({ kind: z.string() }).parse(readJSON(dir, "campaign.json"))
      .kind === "flattened";
  const doc = flat ? loadFlat(dir) : await validateDirectory(dir);
  const { campaign: c } = doc;
  const { width, height } = c.canvas;
  const timing = { width, height, fps: c.fps, frameCount: c.frameCount };
  if (width * height > 8500000 || width * height * timing.frameCount > 4e9)
    throw Error("Reduce project size or duration before rendering.");
  if ("scene" in doc) {
    const data = await prepare(dir, doc);
    const { revision, title, id, ...visual } = doc.campaign;
    // Title and identity appear in the proof. Only the scene supplies visible copy.
    const key = visualKey(
      tools,
      visual,
      doc.scene,
      data.fonts,
      data.images,
      data.code,
      ...(data.models.length ? ["software-canvas2d-v1"] : []),
    );
    const cached = await reuse(run, tools, root, key, video);
    if (!cached)
      await encode(run, tools, video, timing, (sink) =>
        capture(run, data, async (png) => {
          sink.write(png);
          await sink.flush();
        }),
      );
    else await verifyVideo(run, tools, video, timing);
    return { doc, key, area: { width, height, x: 0, y: 0 } };
  }
  const { fit, assets } = doc.campaign;
  const key = visualKey(
    tools,
    "flat",
    { width, height, fps: c.fps },
    fit,
    await fingerprint(dir, assets[0].path),
  );
  const cached = await reuse(run, tools, root, key, video);
  const area =
    cached ??
    (
      await normalizeVideo(
        run,
        tools,
        within(dir, assets[0].path),
        video,
        timing,
        fit,
      )
    ).area;
  await verifyVideo(run, tools, video, timing);
  return { doc, key, area };
}
export function proofFrames(count: number) {
  return [
    ...new Set(
      [0, 120, 180, 255, 359].map((f) => Math.round((f * (count - 1)) / 359)),
    ),
  ];
}
export async function deliver(
  run: Run,
  input: string | Import,
  mode?: Mode,
  root = outputRoot(),
  beforePublish = () => {},
) {
  run.signal.throwIfAborted();
  const tools = preflight();
  const uid = id(),
    stage = localDir(root, ".building-" + uid);
  try {
    const pkg = localDir(stage, "package"),
      video = join(pkg, "video.mp4");
    localDir(stage, "proofs");
    const { doc, key, area } = await render(
      run,
      tools,
      root,
      stage,
      video,
      input,
      mode,
    );
    const { campaign: c, lighting } = doc;
    lighting.mode = modeSchema.parse(mode ?? lighting.mode);
    const { width, height } = c.canvas;
    const { frameCount, fps } = c;
    if (area.x + area.width > width || area.y + area.height > height)
      throw Error("Invalid active image area.");
    if (lighting.layout.reduce((a, b) => a + b) * frameCount > 1200000)
      throw Error("Reduce zone count or duration.");
    const regions = bands(area, lighting.layout, lighting.sampleDepth);
    const samples: Float64Array[] = [],
      stills = new Map<number, Buffer>();
    const picks = proofFrames(frameCount);
    const poster = picks[Math.min(3, picks.length - 1)];
    await decode(
      run,
      tools,
      video,
      { width, height, frameCount, fps },
      (f, rgb) => {
        if (lighting.mode !== "cinematic")
          samples.push(sampleEdges(rgb, width, regions));
        if (picks.includes(f)) stills.set(f, still(rgb, width, height));
      },
    );
    run.report("Proofing", 0, 1);
    const track = compile(lighting, c, samples);
    writeFileSync(join(pkg, "lighting.rgb"), track);
    await proofs(run, stage, doc, stills, track, poster);
    const manifest = await seal(pkg, uid, c, lighting, poster);
    run.report("Verifying", 0, 1);
    await inspect(run, tools, pkg);
    run.signal.throwIfAborted();
    beforePublish();
    const out = within(root, uid);
    renameSync(stage, out);
    if (key) {
      try {
        const temp = within(root, "." + uid + ".json");
        writeFileSync(
          temp,
          JSON.stringify({
            id: uid,
            hash: manifest.files[0].sha256,
            area,
            warnings: [...run.warnings],
          }),
          { flag: "wx" },
        );
        renameSync(temp, within(root, key));
      } catch {
        run.warnings.add("Package ready. Video cache index unavailable.");
      }
    }
    return {
      id: uid,
      dir: join(out, "package"),
      kind: c.kind,
      revision: c.revision,
      mode: lighting.mode,
      frameCount,
      versions: tools.versions,
    };
  } catch (error) {
    rmSync(stage, { recursive: true, force: true });
    run.signal.throwIfAborted();
    throw error;
  }
}
