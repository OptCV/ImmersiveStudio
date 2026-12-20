import { chromium, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";

const browser = await chromium.launch({ channel: "msedge" });
try {
  mkdirSync("proofs", { recursive: true });
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
    reducedMotion: "reduce",
  });
  const base = "http://127.0.0.1:5174";
  const external: string[] = [];
  page.on("pageerror", (error) => external.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") external.push(msg.text());
  });
  await page.route("**/*", (route) => {
    if (new URL(route.request().url()).origin === base) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const slider = page.getByLabel("Seek frame");
  const v = page.locator("video");
  await page.goto(base);
  await expect(v).toBeVisible();
  await expect(v).toHaveJSProperty("paused", true);
  const seek = async (frame: number) => {
    await slider.fill(String(frame));
    await expect(v).toHaveJSProperty("seeking", false);
    await expect(slider).toHaveValue(String(frame));
  };
  await seek(180);
  await expect(page.getByLabel("Timecode")).toHaveText("00:06:00");
  await page.screenshot({ path: "proofs/player-review.png" });
  await button("Clean").click();
  await expect(page.locator(".halo")).toBeHidden();
  await button("Wall").click();
  await button("Next frame").click();
  await expect(slider).toHaveValue("181");
  await seek(350);
  await button("Play").click();
  const frame = () =>
    slider.evaluate((el: HTMLInputElement) => el.valueAsNumber);
  await expect.poll(frame).toBeLessThan(100);
  await button("Pause").click();
  const paused = await frame();
  await page.waitForTimeout(250);
  expect(await frame()).toBe(paused);
  const status = page.getByLabel("Receiver status");
  await button("Wiring").click();
  await button("Start simulation").click();
  await expect(status).toContainText("Idle");
  await page.getByLabel("Test pattern").selectOption("corners");
  await seek(100);
  await button("Play").click();
  await expect(status).toContainText("peak 63 / 63");
  await page.screenshot({ path: "proofs/player-corners.png" });
  await page.getByLabel("Installation profile").selectOption("reversed-200");
  await expect(page.getByText("600 RGB bytes")).toBeVisible();
  await expect(page.getByText(/slot 199/)).toBeVisible();
  await expect(status).toContainText("peak 63 / 63");
  await page.screenshot({ path: "proofs/player-reversed.png" });
  await page.getByLabel("Light offset (ms)").fill("-100");
  await page.getByLabel("Test pattern").selectOption("travel");
  await page.getByLabel("Transport").selectOption("slow");
  await expect(status).toContainText("Light frame");
  const prior = await frame();
  await page.waitForTimeout(400);
  expect(await frame()).not.toBe(prior);
  await page.getByLabel("Transport").selectOption("failed");
  await expect(status).toContainText("Failure · blackout");
  const onFailure = await frame();
  await expect.poll(frame).not.toBe(onFailure);
  await page.getByLabel("Transport").selectOption("normal");
  await expect(status).toContainText("Light frame");
  await button("Pause").click();
  await expect(status).toContainText("Idle");
  await button("Stop simulation").click();
  await expect(status).toContainText("Stopped · peak 0");
  await page.setViewportSize({ width: 1920, height: 1080 });
  await button("Wall").click();
  await seek(255);
  await page.screenshot({ path: "proofs/player-offer.png" });
  await button("Fullscreen").click();
  await expect(page.locator("header")).toBeHidden();
  await expect(page.locator("aside")).toBeHidden();
  await expect(page.locator("canvas").first()).toBeHidden();
  await expect(v).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("header")).toBeVisible();
  await page.addInitScript(() => {
    Object.defineProperty(
      HTMLVideoElement.prototype,
      "requestVideoFrameCallback",
      { value: undefined },
    );
  });
  await page.goto(base + "/?kiosk=1");
  await expect(v).toBeVisible();
  await expect(v).toHaveJSProperty("paused", false);
  await expect(page.locator("header")).toBeHidden();
  await expect.poll(frame).toBeGreaterThan(5);
  await page.screenshot({ path: "proofs/player-kiosk.png" });
  await page.keyboard.press("Escape");
  await button("Pause").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "proofs/player-narrow.png" });
  expect(external).toEqual([]);
  await page.route("**/files/lighting.rgb", (r) => r.fulfill({ status: 404 }));
  await button("Play").click();
  await expect(page.getByRole("alert")).toContainText("Video continues", {
    timeout: 7000,
  });
  await expect(button("Start simulation")).toBeDisabled();
  const noLights = await frame();
  await expect.poll(frame).not.toBe(noLights);
} finally {
  await browser.close();
}
