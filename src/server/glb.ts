import { z } from "zod";
import { validateBytes } from "gltf-validator";
import { createHash } from "node:crypto";
import { maxModel, type ModelAsset } from "../core/product";
import { read } from "./files";
export const digest = (b: Uint8Array) =>
  createHash("sha256").update(b).digest("hex");
const n = z.int().min(0).max(maxModel);
const index = z.int().min(0).max(511);
const floats = (count: number) =>
  z.array(z.number().min(-1e6).max(1e6)).length(count);
const json = z.object({
  asset: z.object({ version: z.literal("2.0") }),
  scene: index.default(0),
  scenes: z
    .array(z.object({ nodes: z.array(index).min(1).max(128) }))
    .length(1),
  nodes: z
    .array(
      z.object({
        mesh: index.optional(),
        children: z.array(index).max(128).default([]),
        matrix: floats(16).optional(),
        rotation: floats(4).optional(),
        translation: floats(3).optional(),
        scale: floats(3).optional(),
      }),
    )
    .min(1)
    .max(128),
  buffers: z
    .array(z.strictObject({ byteLength: n, name: z.string().optional() }))
    .length(1),
  bufferViews: z
    .array(
      z.object({
        buffer: z.literal(0),
        byteLength: n,
        byteOffset: n.default(0),
        byteStride: z.int().min(4).max(252).optional(),
      }),
    )
    .max(512),
  accessors: z
    .array(
      z.object({
        bufferView: index,
        count: z.int().min(1).max(300000),
        type: z.enum(["SCALAR", "VEC2", "VEC3", "VEC4"]),
        componentType: z.union([
          z.literal(5121),
          z.literal(5123),
          z.literal(5125),
          z.literal(5126),
        ]),
        byteOffset: n.default(0),
      }),
    )
    .max(256),
  meshes: z
    .array(
      z.object({
        primitives: z
          .array(
            z.object({
              mode: z.literal(4).default(4),
              attributes: z.strictObject({
                POSITION: index,
                NORMAL: index,
                TEXCOORD_0: index.optional(),
                TEXCOORD_1: index.optional(),
                TANGENT: index.optional(),
                COLOR_0: index.optional(),
              }),
              indices: index.optional(),
              material: index,
            }),
          )
          .min(1)
          .max(24),
      }),
    )
    .min(1)
    .max(24),
  materials: z
    .array(z.object({ alphaMode: z.enum(["OPAQUE", "MASK"]).optional() }))
    .min(1)
    .max(24),
  images: z
    .array(
      z.object({
        bufferView: index,
        mimeType: z.enum(["image/png", "image/jpeg"]),
      }),
    )
    .max(8)
    .default([]),
  textures: z
    .array(z.object({ source: index }))
    .max(8)
    .default([]),
});
function assert(ok: unknown, why: string): asserts ok {
  if (!ok) throw Error(why);
}
export async function inspectGLB(bytes: Uint8Array) {
  assert(
    bytes.length >= 28 && bytes.length <= maxModel,
    "Choose a GLB up to 10 MiB.",
  );
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert(
    b.readUInt32LE() === 0x46546c67 &&
      b.readUInt32LE(4) === 2 &&
      b.readUInt32LE(8) === b.length,
    "Expected a complete binary glTF 2.0 file.",
  );
  const end = 20 + b.readUInt32LE(12),
    start = end + 8;
  assert(
    end % 4 === 0 &&
      start <= b.length &&
      end <= 1024 * 1024 &&
      b.readUInt32LE(16) === 0x4e4f534a &&
      b.readUInt32LE(end + 4) === 0x004e4942 &&
      b.readUInt32LE(end) % 4 === 0 &&
      start + b.readUInt32LE(end) === b.length,
    "Expected aligned JSON and BIN chunks, JSON under 1 MiB.",
  );
  const raw: unknown = JSON.parse(
    new TextDecoder("utf8", { fatal: true }).decode(b.subarray(20, end)),
    (key, value: unknown) => {
      if (
        [
          "uri",
          "extensions",
          "extensionsUsed",
          "extensionsRequired",
          "extras",
          "animations",
          "skins",
          "skin",
          "targets",
          "weights",
          "cameras",
          "camera",
          "sparse",
          "__proto__",
          "prototype",
          "constructor",
        ].includes(key)
      )
        throw Error(
          "Unsupported GLB field " +
            key +
            ". Export a static self-contained mesh without URIs, extras or extensions.",
        );
      return value;
    },
  );
  const parsed = json.safeParse(raw);
  if (!parsed.success)
    throw Error(
      "Unsupported GLB " +
        parsed.error.issues[0].path.join(".") +
        ". Use static triangles, normals, opaque or cutout materials and embedded PNG/JPEG.",
    );
  const g = parsed.data,
    size = g.buffers[0].byteLength;
  assert(
    g.scene === 0 && size <= b.length - start && b.length - start - size < 4,
    "Invalid GLB scene or buffer length.",
  );
  for (const v of g.bufferViews)
    assert(
      v.byteOffset + v.byteLength <= size,
      "Buffer view exceeds GLB data.",
    );
  let memory = 0;
  for (const a of g.accessors) {
    const v = g.bufferViews[a.bufferView];
    const width =
      { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type] *
      (a.componentType === 5121 ? 1 : a.componentType === 5123 ? 2 : 4);
    assert(
      v &&
        a.byteOffset + (a.count - 1) * (v.byteStride ?? width) + width <=
          v.byteLength,
      "Accessor exceeds its buffer view.",
    );
    memory += a.count * width;
  }
  assert(memory <= 24 * 1024 * 1024, "Reduce decoded mesh data to 24 MiB.");
  const visited = new Set<number>();
  let triangles = 0,
    primitives = 0;
  function walk(i: number, depth: number) {
    const node = g.nodes[i];
    assert(
      node && depth <= 24 && !visited.has(i),
      "Invalid, shared or overly deep GLB node.",
    );
    visited.add(i);
    if (node.mesh !== undefined) {
      const mesh = g.meshes[node.mesh];
      assert(mesh, "Invalid mesh index.");
      for (const p of mesh.primitives) {
        assert(
          g.materials[p.material] &&
            Object.values(p.attributes).every(
              (x) => x !== undefined && g.accessors[x],
            ),
          "Invalid material or vertex attribute index.",
        );
        const a = g.accessors[p.indices ?? p.attributes.POSITION];
        assert(a && a.count % 3 === 0, "Invalid triangle count or index.");
        triangles += a.count / 3;
        primitives++;
      }
    }
    for (const child of node.children) walk(child, depth + 1);
  }
  for (const i of g.scenes[0].nodes) walk(i, 1);
  assert(
    visited.size === g.nodes.length &&
      triangles > 0 &&
      triangles <= 100000 &&
      primitives <= 24,
    "Use one scene with at most 100,000 triangles and 24 primitives.",
  );
  const costs: number[] = [];
  for (const image of g.images) {
    const v = g.bufferViews[image.bufferView];
    assert(v, "Invalid texture reference.");
    const offset = start + v.byteOffset;
    const imageData = new Bun.Image(b.subarray(offset, offset + v.byteLength), {
      maxPixels: 2048 * 2048,
    });
    const meta = await imageData.metadata();
    assert(
      meta.width <= 2048 &&
        meta.height <= 2048 &&
        "image/" + meta.format === image.mimeType,
      "Use embedded PNG or JPEG textures up to 2048 per side.",
    );
    await imageData.resize(1, 1).png().buffer();
    costs.push(Math.ceil((meta.width * meta.height * 4 * 4) / 3));
  }
  const textureBytes = g.textures.reduce((sum, t) => sum + costs[t.source], 0);
  assert(
    textureBytes <= 64 * 1024 * 1024,
    "Check texture references and reduce mipmapped textures to 64 MiB.",
  );
  const { issues } = await validateBytes(bytes, {
    format: "glb",
    maxIssues: 32,
  });
  assert(
    !issues.numErrors && !issues.truncated,
    "Khronos validation failed. " +
      (issues.messages.find((m) => m.severity === 0)?.message ??
        "Reduce validation issues."),
  );
  return {
    sha256: digest(bytes),
    triangles,
    textureBytes,
    warnings: issues.messages
      .filter((m) => m.severity === 1)
      .map((m) => ((m.pointer ?? "") + " " + m.message).slice(0, 300)),
  };
}
export function readModel(base: string, a: ModelAsset, still = false) {
  const data = read(base, still ? a.still : a.path, maxModel);
  if (digest(data) !== (still ? a.stillHash : a.sha256))
    throw Error("Model integrity failure. Reimport the approved GLB.");
  return data;
}
