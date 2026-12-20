import { expect, type Page } from "@playwright/test";
export const sample = (color: string) =>
  "PostM5/models/aurel-" + color + ".glb";
export function studio(page: Page) {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const art = page.locator(".art");
  const state = page.getByLabel("Viewer state");
  const pixels = (selector = ".art") =>
    page.locator(selector).evaluate((c: HTMLCanvasElement) => c.toDataURL());
  async function seek(n: number) {
    const el = page.getByLabel("Current frame");
    await el.fill(String(n));
    await el.press("Enter");
    await expect(page.getByLabel("Seek frame")).toHaveValue(String(n));
  }
  const ready = () =>
    expect(art).toHaveAttribute("data-renderer", "webgl", { timeout: 15000 });
  async function create() {
    await page.goto("/");
    await button("Edit a copy").click();
    await page.getByLabel("Campaign title").fill("AUREL · Golden Hour");
    await button("Make copy").click();
    await page.getByText("Interactive 3D copy", { exact: true }).click();
    await page.getByLabel("Gold GLB").setInputFiles(sample("gold"));
    await page.getByLabel("Blue GLB").setInputFiles(sample("blue"));
    const start = Date.now();
    await button("Save as interactive copy").click();
    await ready();
    console.log(
      "Pair import and first 3D draw, ms",
      Date.now() - start,
      page.url(),
    );
  }
  return { button, art, state, pixels, seek, ready, create };
}
