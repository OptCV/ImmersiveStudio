import {
  existsSync,
  lstatSync,
  realpathSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { z } from "zod";
import {
  bindImage,
  editable,
  files,
  fromBrief,
  normalize,
  type Source,
} from "../core/source";
import { fileAsset, imageId, type FileAsset } from "../core/schema";
import { checkWorking, maxUpload, prepareImage } from "./images";
import { StoreError, within, read, readJSON } from "./files";
import { maxModel, modelAsset, modelId } from "../core/product";
import { digest, inspectGLB, readModel } from "./glb";
export { StoreError, within, read, readJSON };

export const projectId = z.string().regex(/^p-[a-f0-9]{32}$/);
const pointer = z.strictObject({
  folder: z.string().regex(/^r-[a-f0-9]{32}$/),
  revision: z.int().positive(),
});
const uid = () => crypto.randomUUID().replaceAll("-", "");
const json = (v: unknown) => JSON.stringify(v, null, 2) + "\n";
function conflict(): never {
  throw new StoreError(
    "A newer revision exists. Reopen the saved version or save a separate copy.",
    409,
  );
}
function write(base: string, path: string, value: string | Uint8Array) {
  const dest = within(base, path);
  writeFileSync(dest, value, { flag: "wx", flush: true });
}
export function loadDirectory(directory: string, editor = false) {
  const base = realpathSync(directory);
  const parts = {
    campaign: readJSON(base, "campaign.json"),
    scene: readJSON(base, "scene.json"),
    lighting: readJSON(base, "cues.json"),
  };
  const doc = editor ? editable(parts) : normalize(parts);
  for (const a of Object.values(doc.campaign.product?.models ?? {})) {
    readModel(base, a);
    readModel(base, a, true);
  }
  for (const asset of files(doc)) {
    read(base, asset.original, maxUpload);
    checkWorking(read(base, asset.path, 18 * 1024 * 1024), asset);
  }
  return doc;
}

type ImportData = { asset: FileAsset; bytes: Uint8Array; working: Uint8Array };
export async function importData(
  usage: FileAsset["usage"],
  credit: string,
  mime: string,
  bytes: Uint8Array,
): Promise<ImportData> {
  const { width, height, working } = await prepareImage(bytes, usage, mime);
  const id = "img-" + uid();
  const asset = fileAsset.parse({
    id,
    usage,
    credit,
    mediaType: mime,
    width,
    height,
    original: "originals/" + id + "." + mime.slice(6),
    path: "assets/" + id + ".png",
  });
  return { asset, bytes, working };
}
export class ProjectStore {
  readonly root: string;
  constructor(
    directory = process.env.STUDIO_WORKSPACE || "workspace",
    private readonly beforePointer?: () => void,
  ) {
    const base = resolve(directory);
    mkdirSync(base, { recursive: true });
    if (lstatSync(base).isSymbolicLink())
      throw new StoreError("Workspace cannot be a link");
    this.root = within(realpathSync(base), "projects");
    mkdirSync(this.root, { recursive: true });
  }
  private base(id: string) {
    return within(this.root, projectId.parse(id));
  }
  private head(id: string) {
    return pointer.parse(readJSON(this.base(id), "current.json"));
  }
  private snapshot(id: string) {
    const head = this.head(id);
    const path = within(this.base(id), head.folder);
    const doc = loadDirectory(path, true);
    if (doc.campaign.id !== id || doc.campaign.revision !== head.revision)
      throw new StoreError("Revision identity mismatch");
    return { doc, path };
  }
  get(id: string) {
    return this.snapshot(id).doc;
  }
  list() {
    return readdirSync(this.root)
      .filter((id) => projectId.safeParse(id).success)
      .flatMap((id) => {
        try {
          if (!existsSync(within(this.base(id), "current.json"))) return [];
          const head = this.head(id);
          const { title } = z
            .object({ title: z.string().max(160) })
            .parse(
              readJSON(within(this.base(id), head.folder), "campaign.json"),
            );
          return [{ id, title, revision: head.revision }];
        } catch {
          return [{ id, title: "Damaged campaign", revision: 0 }];
        }
      });
  }
  create(brief: unknown, imports: ImportData[] = []) {
    const doc = fromBrief(brief);
    for (const item of imports) bindImage(doc, item.asset.usage, item.asset);
    return this.publish(doc, undefined, 0, imports);
  }
  revisionPath(id: string) {
    return within(this.base(id), this.head(id).folder);
  }
  duplicate(id: string, expected: number, title: string, input?: unknown) {
    const previous = this.snapshot(id);
    if (input === undefined && previous.doc.campaign.revision !== expected)
      conflict();
    const doc = input === undefined ? previous.doc : editable(input);
    if (doc.campaign.id !== id || doc.campaign.revision !== expected)
      throw new StoreError("Invalid base revision");
    doc.campaign.title = title;
    return this.publish(doc, previous);
  }
  save(id: string, expected: number, input: unknown) {
    const previous = this.snapshot(id);
    if (previous.doc.campaign.revision !== expected) conflict();
    const doc = editable(input);
    if (previous.doc.campaign.version !== doc.campaign.version)
      throw new StoreError("Save as an interactive copy first.");
    if (doc.campaign.id !== id || doc.campaign.revision !== expected)
      throw new StoreError("Invalid base revision");
    return this.publish(doc, previous, expected);
  }
  async stageModel(id: string, credit: string, bytes: Uint8Array) {
    this.head(id);
    const report = await inspectGLB(bytes);
    const key = "glb-" + uid();
    const dir = within(this.base(id), "uploads", key);
    mkdirSync(dir, { recursive: true });
    mkdirSync(join(dir, "assets"));
    const path = "assets/" + key + ".glb",
      still = "assets/" + key + ".png";
    write(dir, path, bytes);
    write(
      dir,
      "report.json",
      json({ id: key, path, still, credit, ...report }),
    );
    return { key, sha256: report.sha256 };
  }
  async stageStill(id: string, key: string, bytes: Uint8Array) {
    const dir = within(this.base(id), "uploads", modelId.parse(key));
    const asset = modelAsset.parse({
      ...z.record(z.string(), z.unknown()).parse(readJSON(dir, "report.json")),
      stillHash: digest(bytes),
    });
    const image = new Bun.Image(bytes, { maxPixels: 2048 * 2048 });
    const metadata = await image.metadata();
    if (
      metadata.format !== "png" ||
      metadata.width > 2048 ||
      metadata.height > 2048 ||
      bytes.length > maxModel
    )
      throw new StoreError("Expected a model preview PNG up to 2048 pixels.");
    await image.resize(1, 1).png().buffer();
    write(dir, asset.still, bytes);
    write(dir, "asset.json", json(asset));
    return asset;
  }
  async model(id: string, key: string, revision: number, still: boolean) {
    modelId.parse(key);
    const snap = revision ? this.snapshot(id) : undefined;
    if (snap && snap.doc.campaign.revision !== revision) conflict();
    const base = snap?.path ?? within(this.base(id), "uploads", key);
    const a = snap
      ? Object.values(snap.doc.campaign.product?.models ?? {}).find(
          (m) => m.id === key,
        )
      : modelAsset.parse(readJSON(base, "asset.json"));
    if (!a || a.id !== key) throw new StoreError("Unknown model", 404);
    const bytes = readModel(base, a, still);
    if (!still) await inspectGLB(bytes);
    return bytes;
  }
  async stage(
    id: string,
    usage: FileAsset["usage"],
    credit: string,
    mime: string,
    bytes: Uint8Array,
  ) {
    this.head(id);
    const { asset, working } = await importData(usage, credit, mime, bytes);
    const dir = within(this.base(id), "uploads", asset.id);
    mkdirSync(dir, { recursive: true });
    write(dir, "source", bytes);
    write(dir, "working.png", working);
    write(dir, "asset.json", json(asset));
    return asset;
  }
  image(id: string, key: string, revision: number) {
    imageId.parse(key);
    if (!revision) {
      const base = within(this.base(id), "uploads", key);
      const asset = fileAsset.parse(readJSON(base, "asset.json"));
      const image = read(base, "working.png", 18 * 1024 * 1024);
      checkWorking(image, asset);
      return image;
    }
    const snap = this.snapshot(id);
    if (snap.doc.campaign.revision !== revision) conflict();
    const image = files(snap.doc).find((a) => a.id === key);
    if (!image) throw new StoreError("Unknown image", 404);
    return read(snap.path, image.path, 18 * 1024 * 1024);
  }
  private publish(
    input: Source,
    previous?: { doc: Source; path: string },
    expected = 0,
    imports: ImportData[] = [],
  ) {
    const doc = editable(input);
    const c = doc.campaign;
    if (!expected) c.id = "p-" + uid();
    c.revision = expected + 1;
    const dir = this.base(c.id);
    if (!expected) mkdirSync(dir);
    const token = uid(),
      folder = "r-" + token;
    const stage = within(dir, "staging-" + token);
    mkdirSync(stage);
    const temp = within(dir, "pointer-" + token);
    try {
      write(stage, "campaign.json", json(c));
      write(stage, "scene.json", json(doc.scene));
      write(stage, "cues.json", json(doc.lighting));
      mkdirSync(join(stage, "assets"));
      mkdirSync(join(stage, "originals"));
      for (const { asset, bytes, working } of imports) {
        write(stage, asset.original, bytes);
        write(stage, asset.path, working);
      }
      if (previous) {
        for (const a of Object.values(c.product?.models ?? {})) {
          const saved = Object.values(
            previous.doc.campaign.product?.models ?? {},
          ).find((m) => m.id === a.id);
          const src = saved
            ? previous.path
            : within(this.base(previous.doc.campaign.id), "uploads", a.id);
          const known = saved ?? modelAsset.parse(readJSON(src, "asset.json"));
          if (json(known) !== json(a))
            throw new StoreError("Model metadata mismatch");
          write(stage, a.path, readModel(src, a));
          write(stage, a.still, readModel(src, a, true));
        }
        for (const a of files(doc)) {
          const saved = files(previous.doc).find((img) => img.id === a.id);
          const src = saved
            ? previous.path
            : within(this.base(previous.doc.campaign.id), "uploads", a.id);
          const known = saved ?? fileAsset.parse(readJSON(src, "asset.json"));
          if (json(known) !== json(a))
            throw new StoreError("Image metadata mismatch");
          write(
            stage,
            a.path,
            read(src, saved ? a.path : "working.png", 18 * 1024 * 1024),
          );
          write(
            stage,
            a.original,
            read(src, saved ? a.original : "source", maxUpload),
          );
        }
      }
      const validated = loadDirectory(stage, true);
      renameSync(stage, within(dir, folder));
      write(dir, "pointer-" + token, json({ folder, revision: c.revision }));
      try {
        this.beforePointer?.();
      } catch {
        throw new StoreError("Publication interrupted. Retry your save.", 500);
      }
      // No awaits between this recheck and publication. Only the loopback service edits projects.
      if (expected && this.head(c.id).revision !== expected) conflict();
      renameSync(temp, within(dir, "current.json"));
      return validated;
    } finally {
      if (existsSync(stage)) rmSync(stage, { recursive: true, force: true });
      if (existsSync(temp)) rmSync(temp, { force: true });
    }
  }
}
