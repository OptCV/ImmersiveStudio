import { chromium, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { files, type Source } from "../core/source";
import { read } from "../server/store";
import type { Run } from "./tools";
import type {} from "./canvas";
export const renderer = "159.0.4402.55";
export async function script(name: string) {
  const result = await Bun.build({
    target: "browser",
    format: "iife",
    entrypoints: ["src/build/" + name + ".ts"],
  });
  if (!result.success)
    throw Error("Could not bundle local renderer. " + result.logs.join(" "));
  return result.outputs[0].text();
}
export async function inBrowser<T>(
  run: Run,
  code: string,
  work: (page: Page) => Promise<T>,
) {
  run.signal.throwIfAborted();
  const browser = await chromium.launch({ channel: "msedge" }).catch(() => {
    throw Error("Install Microsoft Edge " + renderer + " for local capture.");
  });
  const stop = () => {
    void browser.close().catch(() => {});
  };
  run.signal.addEventListener("abort", stop, { once: true });
  try {
    run.signal.throwIfAborted();
    if (browser.version() !== renderer)
      throw Error(
        "Capture requires Edge " +
          renderer +
          ". Found " +
          browser.version() +
          ". Revalidate and update the renderer pin.",
      );
    const page = await browser.newPage({ offline: true });
    await page.addScriptTag({ content: code });
    return await work(page);
  } finally {
    run.signal.removeEventListener("abort", stop);
    await browser.close();
  }
}
export async function prepare(dir: string, doc: Source) {
  const fonts = [400, 500].map((weight) =>
    readFileSync(
      "node_modules/@fontsource/newsreader/files/newsreader-latin-" +
        weight +
        "-normal.woff2",
      "base64",
    ),
  );
  const images = files(doc).map(({ id, path }): [string, string] => [
    id,
    read(dir, path, 18 * 1024 * 1024).toString("base64"),
  ]);
  return { doc, fonts, images, code: await script("canvas") };
}
export async function capture(
  run: Run,
  input: Awaited<ReturnType<typeof prepare>>,
  send: (png: Buffer) => Promise<void>,
) {
  const { code, ...data } = input;
  const total = data.doc.campaign.frameCount;
  await inBrowser(run, code, async (page) => {
    await page.evaluate((data) => window.setup(data), data);
    for (let i = 0; i < total; i++) {
      run.signal.throwIfAborted();
      const { png, warnings } = await page.evaluate(
        (i) => window.capture(i),
        i,
      );
      for (const warning of warnings) run.warnings.add(warning);
      await send(Buffer.from(png, "base64"));
      run.report("Rendering", i + 1, total);
    }
  });
}
