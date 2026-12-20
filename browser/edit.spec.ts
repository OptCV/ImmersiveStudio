import { test, expect, type Page } from "@playwright/test";
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function create(page: Page, title: string) {
  await page.goto("/");
  await button(page, "Edit a copy").click();
  await page.getByLabel("Campaign title").fill(title);
  await button(page, "Make copy").click();
  await expect(page.locator("h1")).toHaveText(title);
}
async function headline(page: Page) {
  if (!(await button(page, "Headline").isVisible()))
    await button(page, "Branding").click();
  await button(page, "Headline").click();
  return page.getByLabel("Copy", { exact: true });
}
test("create, transform, undo, save, reload, duplicate, unsaved warning and stale tab recovery", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await create(page, "Local original");
  const x = page.getByLabel("X (%)");
  await x.fill("42");
  await x.press("Enter");
  await button(page, "Undo").click();
  await expect(x).toHaveValue("50");
  await button(page, "Redo").click();
  await expect(x).toHaveValue("42");
  const copy = await headline(page);
  await copy.fill("Autumn");
  await button(page, "Hide Subject").click();
  await button(page, "Set 195").click();
  await button(page, "Save").click();
  await expect(page.locator(".revision")).toHaveText("Rev 02");
  await page.reload();
  await expect(page.getByLabel("glintExit frame")).toHaveValue("180");
  await expect(x).toHaveValue("42");
  await expect(button(page, "Hide Subject")).toBeVisible();
  const second = await context.newPage();
  await second.goto(page.url());
  await expect(second.locator("h1")).toHaveText("Local original");
  await (await headline(second)).fill("Other tab");
  await expect(await headline(page)).toHaveValue("Autumn");
  await copy.fill("Winter");
  await button(page, "Save").click();
  await expect(page.locator(".revision")).toHaveText("Rev 03");
  await button(second, "Save").click();
  await expect(second.getByRole("alert")).toContainText("newer revision");
  await button(second, "Save copy").click();
  await second.getByLabel("Campaign title").fill("Local duplicate");
  await button(second, "Make copy").click();
  await expect(second.locator("h1")).toHaveText("Local duplicate");
  await expect(await headline(second)).toHaveValue("Other tab");
  await second.close();
  await page.reload();
  await expect(await headline(page)).toHaveValue("Winter");
  await copy.fill("Unsaved");
  await button(page, "Projects").click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: /Local duplicate/ }).click();
  await button(page, "Close projects").click();
  await expect(copy).toHaveValue("Unsaved");
  await button(page, "Undo").click();
  await expect(copy).toHaveValue("Winter");
  await button(page, "Projects").click();
  await page.screenshot({ path: "proofs/projects.png" });
  await page.getByRole("button", { name: /Local duplicate/ }).click();
  await expect(page.locator("h1")).toHaveText("Local duplicate");
  await expect(await headline(page)).toHaveValue("Other tab");
});
test("local product mask and missing upload recovery", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await create(page, "Local cutout");
  const input = page.getByLabel("Replace product");
  await input.setInputFiles({
    name: "bad.png",
    mimeType: "image/png",
    buffer: Buffer.from("not an image"),
  });
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.locator("h1")).toHaveText("Local cutout");
  await button(page, "Dismiss error").click();
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 400;
    c.height = 600;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#548ba8";
    ctx.beginPath();
    ctx.ellipse(200, 300, 150, 200, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.clearRect(152, 245, 96, 110);
    return c.toDataURL().split(",")[1];
  });
  await input.setInputFiles({
    name: "my cutout.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await expect(button(page, "Restore built-in")).toBeVisible();
  await button(page, "Save").click();
  await expect(page.locator(".revision")).toHaveText("Rev 02");
  await page.reload();
  await expect(button(page, "Restore built-in")).toBeVisible();
  const frame = page.getByLabel("Current frame");
  await frame.fill("120");
  await frame.press("Enter");
  const alpha = () =>
    page.locator(".art").evaluate((canvas: HTMLCanvasElement) => {
      const { data } = canvas.getContext("2d")!.getImageData(0, 0, 540, 960);
      const occupied = new Set<number>();
      for (let i = 3; i < data.length; i += 4)
        if (data[i]) occupied.add((i - 3) / 4);
      const xs = Array.from(occupied, (i) => i % 540),
        ys = Array.from(occupied, (i) => Math.floor(i / 540));
      return {
        hole: occupied.has(270 + 495 * 540),
        left: Math.min(...xs),
        right: Math.max(...xs),
        top: Math.min(...ys),
        bottom: Math.max(...ys),
        count: occupied.size,
      };
    });
  await page.screenshot({ path: "proofs/cutout.png" });
  await button(page, "Solo Subject").click();
  const bounds = await alpha();
  expect(bounds.hole).toBe(false);
  expect(
    (bounds.right - bounds.left) / (bounds.bottom - bounds.top),
  ).toBeCloseTo(0.75, 2);
  expect(Math.abs(bounds.bottom - 681)).toBeLessThan(2);
  await button(page, "Solo Visual Effects").click();
  const mask = await alpha();
  expect(mask.hole).toBe(false);
  expect(mask.count).toBeGreaterThan(3000);
  await button(page, "Reset layers").click();
  await button(page, "Projects").click();
  await button(page, "Duplicate current").click();
  await page.getByLabel("Campaign title").fill("Second cutout");
  await button(page, "Make copy").click();
  await expect(page.locator("h1")).toHaveText("Second cutout");
  await expect(button(page, "Restore built-in")).toBeVisible();
});
