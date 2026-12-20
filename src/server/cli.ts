import { basename, dirname, resolve } from "node:path";
import { realpathSync } from "node:fs";
import { z } from "zod";
import { briefSchema, files } from "../core/source";
import { fileAsset } from "../core/schema";
import {
  ProjectStore,
  importData,
  loadDirectory,
  read,
  readJSON,
} from "./store";
import { maxUpload, prepareImage } from "./images";
import { loadFlat } from "../build/flat";
import { checkInput } from "../build/media";
import { preflight, runContext } from "../build/tools";
import { inspectGLB, readModel } from "./glb";

const local = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/);
const briefFile = briefSchema.extend({
  productAssetId: local.optional(),
  backgroundAssetId: local.optional(),
  logoAssetId: local.optional(),
  images: z
    .array(
      z.strictObject({
        id: local,
        path: z
          .string()
          .regex(/^assets\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/i)
          .refine(
            (path) =>
              !/^assets\/(con|prn|aux|nul|com[0-9]|lpt[0-9])\./i.test(path),
          ),
        mediaType: fileAsset.shape.mediaType,
        credit: fileAsset.shape.credit,
      }),
    )
    .max(3)
    .default([]),
});

export async function createFromFile(file: string, store: ProjectStore) {
  const base = realpathSync(dirname(resolve(file)));
  const { images, productAssetId, backgroundAssetId, logoAssetId, ...brief } =
    briefFile.parse(readJSON(base, basename(file)));
  const remaining = new Map(images.map((asset) => [asset.id, asset]));
  if (remaining.size !== images.length) throw Error("Duplicate image ID");
  const imports = [];
  for (const [usage, id] of [
    ["subject", productAssetId],
    ["background", backgroundAssetId],
    ["branding", logoAssetId],
  ] as const) {
    if (!id) continue;
    const spec = remaining.get(id);
    if (!spec) throw Error("Missing or reused " + usage + " image " + id);
    remaining.delete(id);
    imports.push(
      await importData(
        usage,
        spec.credit,
        spec.mediaType,
        read(base, spec.path, maxUpload),
      ),
    );
  }
  if (remaining.size) throw Error("Unreferenced brief image");
  return store.create(brief, imports);
}

export async function validateDirectory(dir: string) {
  const base = realpathSync(dir);
  const doc = loadDirectory(base);
  for (const asset of Object.values(doc.campaign.product?.models ?? {})) {
    const report = await inspectGLB(readModel(base, asset));
    if (
      report.textureBytes !== asset.textureBytes ||
      report.triangles !== asset.triangles
    )
      throw Error("Model metadata mismatch.");
  }
  for (const asset of files(doc)) {
    const original = read(base, asset.original, maxUpload);
    const decoded = await prepareImage(original, asset.usage, asset.mediaType);
    if (decoded.width !== asset.width || decoded.height !== asset.height)
      throw Error("Original dimensions disagree for " + asset.id);
  }
  return doc;
}

if (import.meta.main) {
  try {
    const [command, path, ...extra] = process.argv.slice(2);
    if (!path || extra.length)
      throw Error("Supply one brief file or revision directory");
    if (command === "create") {
      const store = new ProjectStore();
      const { campaign } = await createFromFile(path, store);
      console.log(
        "Created",
        campaign.title,
        "·",
        campaign.id,
        "· revision",
        campaign.revision,
      );
      console.log(store.revisionPath(campaign.id));
    } else if (command === "validate") {
      const kind = z
        .object({ kind: z.string() })
        .parse(readJSON(realpathSync(path), "campaign.json")).kind;
      const { campaign } =
        kind === "flattened"
          ? loadFlat(realpathSync(path))
          : await validateDirectory(path);
      if (campaign.kind === "flattened")
        await checkInput(
          runContext(),
          preflight(),
          resolve(path, campaign.assets[0].path),
        );
      console.log(
        "Valid",
        campaign.kind,
        campaign.title,
        "·",
        campaign.canvas.width + " × " + campaign.canvas.height,
        "·",
        campaign.frameCount,
        "frames",
      );
    } else throw Error("Unknown action");
  } catch (e) {
    console.error(
      e instanceof Error ? e.message : "Could not read local input",
    );
    process.exitCode = 1;
  }
}
