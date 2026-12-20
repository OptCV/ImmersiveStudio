import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const slider = (page: Page) => page.getByRole("slider", { name: "Seek frame" });
async function seek(page: Page, n: number) {
  const input = page.getByLabel("Current frame");
  await input.fill(String(n));
  await input.press("Enter");
  await expect(slider(page)).toHaveValue(String(n));
}
async function pixels(
  page: Page,
  selector = ".art",
  rect?: [number, number, number, number],
) {
  return page.locator(selector).evaluate((canvas: HTMLCanvasElement, rect) => {
    const ctx = canvas.getContext("2d")!;
    const data = ctx.getImageData(
      ...(rect ?? [0, 0, canvas.width, canvas.height]),
    ).data;
    let result = "";
    for (let i = 0; i < data.length; i += 16000)
      result += String.fromCharCode(...data.subarray(i, i + 16000));
    return btoa(result);
  }, rect);
}
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/");
  await expect(slider(page)).toHaveValue("180");
});
test("simulated viewer at frame 120 preserves the base, mask, wordmark and exact reset", async ({
  page,
}) => {
  await seek(page, 120);
  const original = await pixels(page);
  const halo = await pixels(page, ".halo");
  await button(page, "Simulate viewer").click();
  const position = page.getByLabel("Viewer position");
  const proximity = page.getByLabel("Viewer proximity");
  expect((await pixels(page)) === original).toBe(true);
  const opaque = () =>
    page.locator(".art").evaluate((canvas: HTMLCanvasElement) => {
      const { width, height } = canvas;
      const data = canvas
        .getContext("2d")!
        .getImageData(0, 0, width, height).data;
      for (let i = 3; i < data.length; i += 4)
        if (data[i] !== 255) return false;
      return true;
    });
  await position.fill("0");
  const left = await pixels(page);
  expect(left !== original).toBe(true);
  expect(await opaque()).toBe(true);
  await page.screenshot({ path: "proofs/viewer-left.png" });
  await position.fill("1");
  const right = await pixels(page);
  expect(right !== left).toBe(true);
  expect(await opaque()).toBe(true);
  expect((await pixels(page, ".halo")) === halo).toBe(true);
  // M6 reveals the offer at 65%. Compare within each side of the threshold.
  await proximity.fill("0.6");
  expect((await pixels(page)) === right).toBe(true);
  expect((await pixels(page, ".halo")) !== halo).toBe(true);
  await proximity.fill("1");
  expect((await pixels(page)) !== right).toBe(true);
  await expect(slider(page)).toHaveValue("120");
  await page.screenshot({ path: "proofs/viewer-right.png" });
  for (const role of ["Background", "Branding", "Subject", "Visual Effects"]) {
    await button(page, "Solo " + role).click();
    const b = Buffer.from(await pixels(page), "base64");
    await position.fill("0");
    const a = Buffer.from(await pixels(page), "base64");
    if (role === "Background") {
      const base = 540 * 4 * 660;
      expect(a.subarray(base).equals(b.subarray(base))).toBe(true);
      expect(a.equals(b)).toBe(false);
      expect(await opaque()).toBe(true);
    } else if (role === "Visual Effects") {
      await button(page, "Solo Subject").click();
      const mask = Buffer.from(await pixels(page), "base64");
      let moved = 0,
        outside = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (a.readUInt32LE(i) === b.readUInt32LE(i)) continue;
        moved++;
        if (mask[i + 3] === 0) outside++;
      }
      expect(moved).toBeGreaterThan(1000);
      expect(outside).toBe(0);
    } else expect(a.equals(b)).toBe(true);
    await position.fill("1");
    await button(page, "Reset layers").click();
  }
  await position.fill("0");
  await proximity.fill("0");
  expect((await pixels(page)) === left).toBe(true);
  await button(page, "Reset viewer").click();
  await expect(slider(page)).toHaveValue("120");
  expect((await pixels(page)) === original).toBe(true);
  expect((await pixels(page, ".halo")) === halo).toBe(true);
  await button(page, "Simulate viewer").click();
  await button(page, "Reset preview").click();
  await expect(position).toHaveCount(0);
});

test("layer dependency, mask and branding separation", async ({ page }) => {
  for (const name of [
    "Background",
    "Atmosphere",
    "Subject",
    "Visual Effects",
    "Branding",
    "Environmental Lighting",
  ])
    await expect(button(page, name)).toBeVisible();
  await seek(page, 120);
  const hero = await pixels(page);
  await button(page, "Hide Subject").click();
  const stage = await pixels(page);
  expect(stage !== hero).toBeTruthy();
  await page.locator("main").screenshot({ path: "proofs/stage.png" });
  await button(page, "Hide Visual Effects").click();
  expect((await pixels(page)) === stage).toBeTruthy();
  await button(page, "Reset layers").click();
  expect((await pixels(page)) === hero).toBeTruthy();
  await button(page, "Hide Atmosphere").click();
  expect((await pixels(page)) !== hero).toBeTruthy();
  await button(page, "Solo Subject").click();
  const alone = await pixels(page);
  await page.locator("main").screenshot({ path: "proofs/subject.png" });
  await button(page, "Show Atmosphere").click();
  expect((await pixels(page)) === alone).toBeTruthy();
  await button(page, "Reset layers").click();
  await button(page, "Solo Visual Effects").click();
  await page.locator("main").screenshot({ path: "proofs/effects.png" });
  await button(page, "Reset layers").click();
  await seek(page, 165);
  const corner: [number, number, number, number] = [370, 365, 35, 290];
  const highlight = await pixels(page, ".art", corner);
  await button(page, "Hide Visual Effects").click();
  expect((await pixels(page, ".art", corner)) !== highlight).toBeTruthy();
  const label: [number, number, number, number] = [205, 461, 135, 85];
  await button(page, "Hide Atmosphere").click();
  const packaging = await pixels(page, ".art", label);
  await button(page, "Show Visual Effects").click();
  await seek(page, 255);
  const branding = await pixels(page);
  expect((await pixels(page, ".art", label)) === packaging).toBeTruthy();
  await button(page, "Hide Branding").click();
  expect((await pixels(page)) !== branding).toBeTruthy();
  expect((await pixels(page, ".art", label)) === packaging).toBeTruthy();
});
test("right peak, pixel identity, zone overlay and linked marker", async ({
  page,
}) => {
  const clean = await pixels(page),
    lit = await pixels(page, ".halo");
  const edge: [number, number, number, number] = [528, 390, 12, 140];
  const trail = await pixels(page, ".art", edge);
  const red = (x: number) =>
    page
      .locator(".halo")
      .evaluate(
        (c: HTMLCanvasElement, x) =>
          c.getContext("2d")!.getImageData(x, 125, 1, 1).data[0],
        x,
      );
  expect(await red(142)).toBeGreaterThan((await red(38)) + 80);
  await button(page, "Hide Environmental Lighting").click();
  expect((await pixels(page)) === clean).toBeTruthy();
  expect(await red(142)).toBe(0);
  await page.locator("main").screenshot({ path: "proofs/dark.png" });
  await button(page, "Show Environmental Lighting").click();
  expect((await pixels(page, ".halo")) === lit).toBeTruthy();
  await button(page, "Zones").click();
  await expect(page.getByLabel("Zone colors")).toBeVisible();
  await page.locator("main").screenshot({ path: "proofs/zones.png" });
  await button(page, "Clean").click();
  await expect(page.locator(".halo")).toBeHidden();
  expect((await pixels(page)) === clean).toBeTruthy();
  await button(page, "Wall").click();
  await button(page, "Hide Visual Effects").click();
  expect((await pixels(page, ".art", edge)) !== trail).toBeTruthy();
  await button(page, "Show Visual Effects").click();
  // Dust moves and the headline starts fading in at 190, independently of glintExit.
  await button(page, "Hide Branding").click();
  await button(page, "Hide Atmosphere").click();
  const peak = await pixels(page);
  await button(page, "Set 195").click();
  await expect(slider(page)).toHaveValue("195");
  expect((await pixels(page)) === peak).toBeTruthy();
  expect((await pixels(page, ".halo")) === lit).toBeTruthy();
  await seek(page, 180);
  expect((await pixels(page)) !== peak).toBeTruthy();
  expect((await pixels(page, ".halo")) !== lit).toBeTruthy();
  await button(page, "Reset marker").click();
  await button(page, "Reset layers").click();
  expect((await pixels(page)) === clean).toBeTruthy();
  await button(page, "1:1").click();
  await expect(page.locator(".art")).toHaveAttribute("width", "1080");
  await button(page, "Fit").click();
  await expect(page.locator(".art")).toBeInViewport({ ratio: 1 });
});
test("keyboard, focus, scrub, selection and narrow drawers", async ({
  page,
}) => {
  await page.keyboard.press("Home");
  await expect(slider(page)).toHaveValue("0");
  await page.keyboard.press("ArrowLeft");
  await expect(slider(page)).toHaveValue("359");
  await button(page, "Next frame").click();
  await expect(slider(page)).toHaveValue("0");
  await button(page, "Loop").click();
  await button(page, "Previous frame").click();
  await expect(slider(page)).toHaveValue("0");
  await button(page, "Loop").click();
  await slider(page).press("ArrowRight");
  await expect(slider(page)).toHaveValue("1");
  const box = (await slider(page).boundingBox())!;
  await slider(page).click({
    position: { x: box.width / 4, y: box.height - 18 },
  });
  expect(Number(await slider(page).inputValue())).toBeCloseTo(90, -1);
  const marker = page.getByLabel("glintExit frame");
  await marker.fill("195");
  await marker.press("Home");
  await expect(slider(page)).not.toHaveValue("0");
  await marker.press("Enter");
  await expect(slider(page)).toHaveValue("195");
  await button(page, "Branding").click();
  await button(page, "Headline").click();
  await page.locator(".art").click();
  await page.keyboard.press("Space");
  await expect(button(page, "Pause")).toBeVisible();
  await expect(slider(page)).not.toHaveValue("195");
  await page.keyboard.press("Space");
  await expect(button(page, "Play")).toBeVisible();
  await expect(button(page, "Headline")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, "Layers").click();
  await button(page, "Hide Subject").click();
  await page.keyboard.press("Escape");
  await button(page, "Inspector").click();
  await expect(marker).toBeVisible();
  await button(page, "Close inspector").click();
  await button(page, "Expand preview").click();
  await expect(page.locator(".art")).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  await expect(button(page, "Layers")).toBeVisible();
});
test("normal-speed cycle, no remote requests or media acquisition", async ({
  page,
}) => {
  const requests: string[] = [];
  const check = (url: string) => {
    if (!/^(https?|ws):\/\/127\.0\.0\.1:5173\//.test(url)) requests.push(url);
  };
  page.on("request", (req) => check(req.url()));
  page.on("websocket", (ws) => check(ws.url()));
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: () => {
        document.body.dataset.media = "requested";
        throw Error("unexpected media");
      },
    });
  });
  await page.reload();
  await seek(page, 345);
  await button(page, "Play").click();
  const frames = await page.evaluate(async () => {
    const start = performance.now();
    const frames: number[] = [];
    while (performance.now() - start < 12200) {
      await new Promise(requestAnimationFrame);
      frames.push(
        Number(document.querySelector<HTMLInputElement>("[type=range]")!.value),
      );
    }
    return frames;
  });
  await button(page, "Pause").click();
  const unique = new Set(frames);
  console.log("Observed distinct frames over 12.2s", unique.size, "of 360");
  expect(frames.some((f, i) => f < 15 && frames[i - 1] > 345)).toBeTruthy();
  expect(frames.some((f) => f >= 175 && f < 185)).toBeTruthy();
  expect(await page.locator("body").getAttribute("data-media")).toBeNull();
  expect(requests).toEqual([]);
});
