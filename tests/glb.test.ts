import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { inspectGLB } from "../src/server/glb";
import { maxModel, yaw, defaults } from "../src/core/product";
import { PNG } from "pngjs";

const model = (key: string) =>
  readFileSync("PostM5/models/aurel-" + key + ".glb");
const gold = model("gold");
const end = 20 + gold.readUInt32LE(12);
const original = JSON.parse(gold.toString("utf8", 20, end));
// Repack a fixture with intact GLB framing so malformed input reaches each check.
function fixture(fields: Record<string, unknown>, append = Buffer.alloc(0)) {
  const json = Buffer.from(JSON.stringify({ ...original, ...fields }));
  const chunk = Buffer.alloc(Math.ceil(json.length / 4) * 4, 32);
  json.copy(chunk);
  const bin = Buffer.concat([
    gold.subarray(end + 8),
    append,
    Buffer.alloc((4 - (append.length % 4)) % 4),
  ]);
  const out = Buffer.concat([
    gold.subarray(0, 20),
    chunk,
    gold.subarray(end, end + 8),
    bin,
  ]);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(chunk.length, 12);
  out.writeUInt32LE(bin.length, 20 + chunk.length);
  return out;
}
test("Khronos and static profile validate both supplied bottles", async () => {
  for (const [color, triangles] of [
    ["gold", 10928],
    ["blue", 13118],
  ] as const) {
    expect(await inspectGLB(model(color))).toMatchObject({
      triangles,
      warnings: [],
      textureBytes: 0,
    });
  }
});
test("GLB rejects malformed and unsupported resources before browser loading", async () => {
  const broken = Buffer.from(gold);
  broken.writeUInt32LE(1, 4);
  for (const bytes of [
    broken,
    Buffer.alloc(44),
    Buffer.alloc(maxModel + 1),
    gold.subarray(0, -4),
    fixture({
      buffers: [{ byteLength: 128, uri: "https://example.invalid/data.bin" }],
    }),
    fixture({ images: [{ uri: "data:," }] }),
    fixture({ extras: { script: "no" } }),
    fixture({ skins: [] }),
    fixture({ extensionsRequired: ["KHR_draco_mesh_compression"] }),
    fixture({ animations: [] }),
    fixture({ materials: [{ alphaMode: "BLEND" }] }),
    fixture({ nodes: [{ children: [0] }] }),
    fixture({ bufferViews: [{ buffer: 0, byteLength: 9999999 }] }),
    fixture({ accessors: [{ ...original.accessors[0], bufferView: 511 }] }),
  ]) {
    await expect(inspectGLB(bytes)).rejects.toThrow();
  }
});
test("embedded PNG dimensions, range and mipmap budget", async () => {
  function texture(w: number, h: number, count: number) {
    const png = PNG.sync.write({
      width: w,
      height: h,
      data: Buffer.alloc(w * h * 4, 255),
    });
    const offset = gold.length - end - 8;
    return fixture(
      {
        buffers: [{ byteLength: offset + png.length }],
        bufferViews: [
          ...original.bufferViews,
          { byteLength: png.length, byteOffset: offset, buffer: 0 },
        ],
        images: [
          { bufferView: original.bufferViews.length, mimeType: "image/png" },
        ],
        textures: Array.from({ length: count }, () => ({ source: 0 })),
      },
      png,
    );
  }
  expect((await inspectGLB(texture(6, 4, 1))).textureBytes).toBe(128);
  await expect(inspectGLB(texture(2049, 1, 1))).rejects.toThrow("2048");
  await expect(inspectGLB(texture(1600, 1600, 5))).rejects.toThrow("64 MiB");
});
test("absolute turn keys, clamp and reseek", () => {
  const p = defaults;
  for (const [n, value] of [
    [0, -6],
    [120, 0],
    [180, 6],
    [255, 0],
    [360, -6],
    [120, 0],
  ])
    expect(yaw(p, n)).toBe(value);
  expect(yaw(p, 120, -0.5)).toBe(-9);
  expect(yaw({ ...p, turn: 12 }, 180, 1)).toBe(24);
  expect(yaw({ ...p, turn: 12 }, 0, -1)).toBe(-24);
});
