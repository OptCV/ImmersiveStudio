import { test, expect, type Page } from "@playwright/test";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function seek(page: Page, n: number) {
  const f = page.getByLabel("Current frame");
  await f.fill(String(n));
  await f.press("Enter");
  await expect(page.getByRole("slider", { name: "Seek frame" })).toHaveValue(
    String(n),
  );
}
async function make(page: Page, cool: boolean) {
  await button(page, "Projects").click();
  await button(page, "New campaign").click();
  if (cool)
    await page.getByLabel("Template variant").selectOption("aurel-blue");
  await button(page, "Create campaign").click();
  await expect(page.locator("h1")).toHaveText(
    "AUREL · " + (cool ? "Blue" : "Golden") + " Hour",
  );
  await expect(button(page, "Save")).toBeVisible();
  return page.url();
}
async function measure(page: Page) {
  return page.locator(".art").evaluate((canvas: HTMLCanvasElement) => {
    const w = canvas.width,
      h = canvas.height;
    const { data } = canvas.getContext("2d")!.getImageData(0, 0, w, h);
    let x0 = w,
      x1 = 0,
      y0 = h,
      y1 = 0,
      area = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (data[4 * (y * w + x) + 3] > 64) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
          area++;
        }
    return { base: y1 / h, ratio: (x1 - x0) / (y1 - y0), area };
  });
}
test("two briefs, masks, lighting, copy, palette and landscape fit", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/");
  const warm = await make(page, false);
  await seek(page, 255);
  await page.screenshot({ path: "proofs/golden-hour.png" });
  await button(page, "Solo Subject").click();
  const amber = await measure(page);
  const blue = await make(page, true);
  expect(blue).not.toBe(warm);
  await expect(page.getByLabel("Product shape")).toHaveValue("round");
  await expect(page.getByLabel("Wall peak")).toHaveValue("42");
  await expect(page.getByLabel("Light color")).toHaveValue("#daeeff");
  await page.screenshot({ path: "proofs/blue-peak.png" });
  await button(page, "Solo Subject").click();
  const round = await measure(page);
  expect(round.base).toBeCloseTo(0.71, 2);
  expect(round.base).toEqual(amber.base);
  expect(round.area).toBeLessThan(amber.area);
  await button(page, "Reset layers").click();
  await seek(page, 120);
  await page.locator("main").screenshot({ path: "proofs/blue-mask.png" });
  await seek(page, 255);
  await page.screenshot({ path: "proofs/blue-hour.png" });
  await button(page, "Landscape").click();
  await expect(page.locator(".art")).toHaveAttribute("width", "960");
  await expect(page.locator(".art")).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: "proofs/landscape.png" });
  await button(page, "Solo Subject").click();
  const wide = await measure(page);
  expect(wide.ratio).toBeCloseTo(round.ratio, 2);
  expect(wide.base).toBeCloseTo(0.71, 2);
  await button(page, "Reset layers").click();
  await seek(page, 180);
  await page.locator("main").screenshot({ path: "proofs/landscape-peak.png" });
  await page.getByLabel("Product shape").selectOption("faceted");
  await button(page, "Set 195").click();
  await button(page, "Apply timing").click();
  await page.getByLabel("Wall peak").press("ArrowRight");
  await page.getByLabel("Light color").fill("#55aaff");
  await button(page, "Branding").click();
  await button(page, "CTA").click();
  await expect(page.getByLabel("Copy", { exact: true })).toHaveValue(
    "Explore the evening edition",
  );
  await page.getByLabel("Copy", { exact: true }).fill("Try Blue Hour");
  await button(page, "Save").click();
  await expect(page.locator(".revision")).toHaveText("Rev 02");
  await page.reload();
  await expect(page.getByLabel("Wall peak")).toHaveValue("43");
  await expect(page.getByLabel("glintExit frame")).toHaveValue("195");
  await expect(page.getByLabel("Light color")).toHaveValue("#55aaff");
  await expect(page.getByLabel("Product shape")).toHaveValue("faceted");
  await expect(page.locator(".art")).toHaveAttribute("width", "960");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".art")).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: "proofs/narrow-editor.png" });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(warm);
  await expect(page.getByLabel("Wall peak")).toHaveValue("55");
  await expect(page.getByLabel("Light color")).toHaveValue("#ffc276");
  await expect(page.locator(".art")).toHaveAttribute("width", "540");
  await page.goto("/");
  await expect(button(page, "Edit a copy")).toBeVisible();
});
