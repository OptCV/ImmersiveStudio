// Executed by Node 24. Keep the Playwright driver and its Edge pipes together.
import { chromium, type Browser } from "@playwright/test";
import type {} from "./canvas";
import type {} from "./sheet";

export type CaptureJob = {
  renderer: string;
  code: string;
} & (
  | { scene: Parameters<Window["setup"]>[0]; first: number }
  | { proof: Parameters<Window["approval"]>[0] }
);

let browser: Browser | undefined;
process.once("disconnect", () => void browser?.close());

async function render(job: CaptureJob) {
  // Drawing a WebGL surface can promote Canvas 2D mid-shot in Edge. Keep
  // compositing on one raster backend while Three.js retains WebGL 2.
  const args =
    "scene" in job && job.scene.models.length
      ? ["--disable-accelerated-2d-canvas"]
      : [];
  browser = await chromium.launch({ channel: "msedge", args }).catch(() => {
    throw Error(
      "Install Microsoft Edge " + job.renderer + " for local capture.",
    );
  });
  if (!process.connected) return;
  if (browser.version() !== job.renderer)
    throw Error(
      "Capture requires Edge " +
        job.renderer +
        ". Found " +
        browser.version() +
        ". Revalidate and update the renderer pin.",
    );
  const page = await browser.newPage({ offline: true });
  // Only the Studio bundle is code. Campaign data travels as evaluate arguments.
  await page.addScriptTag({ content: job.code });
  if ("proof" in job) {
    const png = await page.evaluate((data) => window.approval(data), job.proof);
    process.send!({ png, warnings: [] });
    return;
  }
  await page.evaluate((data) => window.setup(data), job.scene);
  for (let i = job.first; process.connected; i++) {
    const frame = await page.evaluate((index) => window.capture(index), i);
    // The parent acknowledges a frame only after the encoder consumes it.
    const next = new Promise<boolean>((resolve) => {
      const stop = () => resolve(false);
      process.once("disconnect", stop);
      process.once("message", (value) => {
        process.off("disconnect", stop);
        resolve(value === "next");
      });
    });
    process.send!(frame);
    if (!(await next)) return;
  }
}

process.once("message", async (job: CaptureJob) => {
  try {
    await render(job);
  } catch (error) {
    if (process.connected)
      process.send!({
        error: error instanceof Error ? error.message : "Edge failed",
      });
    process.exitCode = 1;
  } finally {
    await browser?.close();
    if (process.connected) process.disconnect?.();
  }
});
