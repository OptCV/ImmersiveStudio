import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
    reducedMotion: "reduce",
  });
  const base = "http://127.0.0.1:5174";
  await page.route("**/*", (r) =>
    new URL(r.request().url()).origin === base ? r.continue() : r.abort(),
  );
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const status = page.getByLabel("Receiver status");
  await page.goto(base);
  await expect(button("Arm loopback")).toBeVisible();
  await button("Wiring").click();
  await page.getByLabel("Test pattern").selectOption("corners");
  await button("Arm loopback").click();
  await expect(status).toContainText("Idle");
  await button("Play").click();
  await expect(status).toContainText("peak 3 / 25");
  await page.screenshot({ path: "proofs/player-ddp.png" });
  await button("Pause").click();
  await expect(status).toContainText("peak 0 / 25");
  await button("Play").click();
  await expect(status).toContainText("peak 3 / 25");
  await button("Fullscreen").click();
  await expect(page.locator("header")).toBeHidden();
  await page.keyboard.press("s");
  await page.keyboard.press("Escape");
  await expect(button("Arm loopback")).toBeVisible();
  await expect(page.locator("video")).toHaveJSProperty("paused", false);
} finally {
  await browser.close();
}
