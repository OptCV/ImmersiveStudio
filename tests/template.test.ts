import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { PNG } from "pngjs";
import { fromBrief, reference, files, setAspect } from "../src/core/source";
import { evaluate } from "../src/core/evaluate";
import { validateProject } from "../src/core/project";
import { createFromFile, validateDirectory } from "../src/server/cli";
import { ProjectStore } from "../src/server/store";
import warm from "../examples/briefs/golden-hour.json";
import cool from "../examples/briefs/blue-hour.json";

test("subject opacity scales all attached effects without changing wall intent", () => {
  const doc = fromBrief(cool);
  const result = () =>
    evaluate(validateProject(doc.campaign, doc.scene, doc.lighting), 165);
  const original = result();
  doc.scene.elements.find((el) => el.id === "hero")!.opacity = 0;
  const invisible = result();
  expect(
    invisible.operations.filter((op) => op.subject).map((op) => op.opacity),
  ).toEqual([0, 0, 0]);
  expect(invisible.rgb).toEqual(original.rgb);
});

test("Golden Hour normalizes exactly, Blue Hour replaces copy, shape and all tints", () => {
  expect(fromBrief(warm)).toEqual(reference);
  const blue = fromBrief(cool);
  expect(blue.campaign.palette).toEqual(cool.palette);
  expect(blue.campaign.assets.find((a) => a.id === "bottle")).toMatchObject({
    shape: "round",
  });
  expect(blue.lighting.cues.find((c) => c.effect === "bloom")?.intensity).toBe(
    0.42,
  );
  expect(
    blue.lighting.cues.every((c) => c.color === cool.palette.light),
  ).toBeTrue();
  expect(blue.lighting.baseColor).not.toEqual(reference.lighting.baseColor);
  expect(
    blue.scene.elements
      .filter((el) => el.kind === "text")
      .map((t) => t.content),
  ).toEqual([cool.wordmark, cool.headline, cool.cta]);
  const wide = fromBrief({ ...cool, aspect: "landscape" });
  expect(wide.campaign.canvas).toMatchObject({ width: 1920, height: 1080 });
  expect(wide.lighting.layout).toEqual([32, 18, 32, 18]);
  setAspect(wide, false);
  expect(wide).toEqual(blue);
  for (const override of [
    { template: { id: "fragrance-window", version: 2 } },
    { artwork: "file.js" },
    { lightIntensity: 1.2 },
    { headline: "" },
    { glintExit: 150 },
    { unexpected: true },
  ])
    expect(() => fromBrief({ ...warm, ...override })).toThrow();
});
test("CLI creates independent validated revisions with local image overrides", async () => {
  const dir = mkdtempSync(resolve("node_modules", "cli test "));
  try {
    const store = new ProjectStore(dir);
    const original = await createFromFile(
      "examples/briefs/golden-hour.json",
      store,
    );
    const blue = await createFromFile("examples/briefs/blue-hour.json", store);
    expect(blue.campaign.id).not.toBe(original.campaign.id);
    const data = Buffer.alloc(400, 200);
    data[3] = 0;
    mkdirSync(resolve(dir, "assets"));
    writeFileSync(
      resolve(dir, "assets/test.png"),
      PNG.sync.write({ width: 10, height: 10, data }),
    );
    const path = resolve(dir, "brief.json");
    const images = ["subject", "background", "logo"].map((id) => ({
      id,
      path: "assets/test.png",
      mediaType: "image/png",
      credit: "Original test fixture",
    }));
    const brief = {
      ...cool,
      images,
      productAssetId: "subject",
      backgroundAssetId: "background",
      logoAssetId: "logo",
      aspect: "landscape",
    };
    writeFileSync(path, JSON.stringify(brief));
    const custom = await createFromFile(path, store);
    expect(files(custom)).toHaveLength(3);
    expect(
      await validateDirectory(store.revisionPath(custom.campaign.id)),
    ).toEqual(custom);
    expect(store.get(original.campaign.id)).toEqual(original);
    expect(store.get(blue.campaign.id)).toEqual(blue);
    writeFileSync(path, JSON.stringify({ ...brief, logoAssetId: "missing" }));
    await expect(createFromFile(path, store)).rejects.toThrow("missing");
    images[0].path = "../outside.png";
    writeFileSync(path, JSON.stringify(brief));
    await expect(createFromFile(path, store)).rejects.toThrow();
    expect(store.list()).toHaveLength(3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
