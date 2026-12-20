import { test, expect } from "@playwright/test";
import { studio, sample } from "./modelFlow";
test("3D product import, roles, mounted yaw, damaged replacement, fallback and reload", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1366, height: 768 });
  const { button, art, pixels, ready, seek, create } = studio(page);
  const problems: string[] = [];
  page.on("pageerror", (err) => problems.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") console.log(msg.text().slice(0, 200));
  });
  await page.route("**/*", (r) => {
    if (new URL(r.request().url()).origin === "http://127.0.0.1:5173")
      return r.continue();
    problems.push(r.request().url());
    return r.abort();
  });
  await create();
  await seek(120);
  await page.screenshot({ path: "proofs/model-gold.png" });
  const baseline = await pixels();
  await seek(119);
  await page.getByLabel("Current frame").blur();
  await page.keyboard.press("ArrowRight");
  const compare = async (baseline: string) => {
    const diff = await art.evaluate(async (c: HTMLCanvasElement, url) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      const a = document.createElement("canvas");
      a.width = c.width;
      a.height = c.height;
      const ctx = a.getContext("2d")!;
      ctx.drawImage(img, 0, 0);
      const first = ctx.getImageData(0, 0, c.width, c.height).data;
      const second = c
        .getContext("2d")!
        .getImageData(0, 0, c.width, c.height).data;
      let max = 0,
        sum = 0;
      first.forEach((x, i) => {
        const d = Math.abs(x - second[i]);
        max = Math.max(max, d);
        sum += d;
      });
      return { max, mean: sum / first.length };
    }, baseline);
    console.log("pixel comparison", diff);
    expect(diff.max).toBeLessThanOrEqual(3);
    expect(diff.mean).toBeLessThan(0.05);
  };
  await compare(baseline);
  await button("Solo Subject").click();
  for (const angle of [-24, 0, 24]) {
    const front = page.getByLabel("Front (°)");
    await front.fill(String(angle));
    await front.press("Enter");
    const bounds = await art.evaluate((c: HTMLCanvasElement) => {
      const { width: w, height: h } = c;
      const d = c.getContext("2d")!.getImageData(0, 0, w, h).data;
      let bottom = 0,
        top = h,
        min = w,
        max = 0;
      for (let i = 3; i < d.length; i += 4)
        if (d[i] > 80) {
          const x = ((i - 3) / 4) % w,
            y = Math.floor(i / 4 / w);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
          min = Math.min(min, x);
          max = Math.max(max, x);
        }
      return { top, bottom, min, max };
    });
    console.log(angle, bounds);
    expect(Math.abs(bounds.bottom - 681)).toBeLessThanOrEqual(2);
    expect(bounds.min).toBeGreaterThanOrEqual(129);
    expect(bounds.max).toBeLessThanOrEqual(411);
  }
  await button("Reset turn").click();
  await button("Reset layers").click();
  await seek(165);
  await button("Solo Subject").click();
  const rgba = () =>
    art.evaluate((c: HTMLCanvasElement) => {
      const b = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      let s = "";
      for (let i = 3; i < b.length; i += 4) s += String.fromCharCode(b[i]);
      return btoa(s);
    });
  const mask = Buffer.from(await rgba(), "base64");
  await button("Solo Visual Effects").click();
  await page.locator("main").screenshot({ path: "proofs/model-mask.png" });
  // Exclude the intentionally detached streak on the right and the contact shadow.
  const glint = Buffer.from(await rgba(), "base64")
    .subarray(0, 540 * 617)
    .map((x, i) => (i % 540 < 350 ? x : 0));
  expect(glint.some(Boolean)).toBe(true);
  expect(glint.some((x, i) => x > 0 && !mask[i])).toBe(false);
  await button("Hide Subject").click();
  expect(Buffer.from(await rgba(), "base64").some(Boolean)).toBe(false);
  await button("Reset layers").click();
  await seek(180);
  const clean = await pixels(),
    halo = await pixels(".halo");
  await button("Hide Environmental Lighting").click();
  await compare(clean);
  await button("Show Environmental Lighting").click();
  await button("Hide Visual Effects").click();
  expect((await pixels(".halo")) === halo).toBe(true);
  await button("Reset layers").click();
  await button("Hide Subject").click();
  expect(Buffer.from(await rgba(), "base64").every((x) => x === 255)).toBe(
    true,
  );
  await button("Reset layers").click();
  await button("Hero").click();
  await page.getByText("Replace 3D assets").click();
  await page.getByLabel("Replace Gold GLB").setInputFiles({
    name: "broken.glb",
    mimeType: "model/gltf-binary",
    buffer: Buffer.alloc(64),
  });
  await expect(page.locator(".notice")).toContainText("glTF");
  await compare(clean);
  let resolve!: () => void;
  const delayed = new Promise<void>((r) => (resolve = r));
  const pattern = /\/models\/glb-.*revision=0&still=0/;
  await page.route(
    pattern,
    async (route) => {
      const response = await route.fetch();
      await delayed;
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  const loading = page.waitForRequest(pattern);
  await page.getByLabel("Replace Gold GLB").setInputFiles(sample("blue"));
  await loading;
  await button("Undo").click();
  await ready();
  resolve();
  for (let i = 0; i < 2; i++) {
    await button("Redo").click();
    await ready();
    expect((await pixels()) === clean).toBe(false);
    await button("Undo").click();
    await ready();
    await compare(clean);
  }
  await page.reload();
  await ready();
  // Isolate the entire glint in a read-only response copy. The normal effects
  // solo above intentionally includes a detached trail and a floor shadow.
  await page.route(
    /\/api\/projects\/p-[0-9a-f]+$/,
    async (route) => {
      const response = await route.fetch();
      const doc = await response.json();
      for (const el of doc.scene.elements) {
        if (el.kind === "shadow" || el.kind === "trail") el.visible = false;
      }
      await route.fulfill({ response, json: doc });
    },
    { times: 1 },
  );
  await page.reload();
  await ready();
  await seek(165);
  await page.getByLabel("Turn (°)", { exact: true }).fill("0");
  await page.getByLabel("Turn (°)", { exact: true }).press("Enter");
  for (const color of ["gold", "blue"]) {
    await page.getByLabel("Authored product").selectOption(color);
    for (const angle of [-24, 0, 24]) {
      const front = page.getByLabel("Front (°)");
      await front.fill(String(angle));
      await front.press("Enter");
      await button("Solo Subject").click();
      const alpha = Buffer.from(await rgba(), "base64");
      const base = Math.floor(alpha.findLastIndex((v) => v > 80) / 540);
      expect(Math.abs(base - 681)).toBeLessThanOrEqual(2);
      await button("Solo Visual Effects").click();
      const highlight = Buffer.from(await rgba(), "base64");
      expect(highlight.some(Boolean)).toBe(true);
      expect(highlight.some((v, i) => v > 0 && !alpha[i])).toBe(false);
      await button("Reset layers").click();
    }
  }
  await page.reload();
  await ready();
  await button("Preview fallback").click();
  await expect(art).toHaveAttribute("data-renderer", "still");
  await button("Preview fallback").click();
  await page.addInitScript(() => {
    const proto = HTMLCanvasElement.prototype;
    const original = proto.getContext;
    Object.defineProperty(proto, "getContext", {
      value: function (type: string, ...args: unknown[]) {
        return type === "webgl2"
          ? null
          : Reflect.apply(original, this, [type, ...args]);
      },
    });
  });
  await page.reload();
  await expect(art).toHaveAttribute("data-renderer", "still");
  await expect(page.locator(".caption")).toContainText("WebGL 2 unavailable");
  await page.screenshot({ path: "proofs/model-fallback.png" });
  await page.goto("/");
  await expect(art).toHaveAttribute("data-renderer", "canvas");
  expect(problems).toEqual([]);
});
