import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { studio } from "./modelFlow";

if (process.env.STUDIO_M6)
  test("bake separate Gold and Blue masters and verify simulation isolation", async ({
    page,
  }) => {
    test.setTimeout(600000);
    await page.setViewportSize({ width: 1920, height: 1080 });
    const { button, state, art, create, seek, ready } = studio(page);
    const screen = (name: string) =>
      page.screenshot({ path: "proofs/m6-" + name + ".png" });
    const product = page.getByLabel("Authored product");
    const root = (url: string) =>
      join(
        process.env.STUDIO_WORKSPACE!,
        "projects",
        new URL(url).searchParams.get("project")!,
      );
    function source(url: string) {
      const path = root(url);
      return join(
        path,
        JSON.parse(readFileSync(join(path, "current.json"), "utf8")).folder,
      );
    }
    const snapshot = (url: string) =>
      ["campaign.json", "scene.json", "cues.json"].map((f) =>
        readFileSync(join(source(url), f), "utf8"),
      );
    async function build() {
      await button("Export").click();
      const dialog = page.getByRole("dialog", { name: "Export campaign" });
      const start = Date.now();
      await button("Build package").click();
      const error = dialog.getByRole("alert");
      await expect(error.or(dialog.locator("video"))).toBeVisible({
        timeout: 180000,
      });
      if (await error.count()) throw Error(await error.innerText());
      const path = await dialog.locator("code").innerText();
      console.log("Export ms", Date.now() - start, path);
      await button("Close export").click();
      return path;
    }
    await create();
    const gold = page.url(),
      first = snapshot(gold);
    console.log("Gold source", source(gold));
    await seek(120);
    await button("Simulate viewer").click();
    await button("Replay 120").click();
    async function checkpoint(
      seq: number,
      color: string,
      mode: string,
      yaw?: number,
    ) {
      await page.waitForFunction(
        (n) =>
          document
            .querySelector("output[data-seq]")
            ?.getAttribute("data-seq") === String(n),
        seq,
        { timeout: 7000 },
      );
      await expect(state).toHaveAttribute("data-variant", color);
      await expect(state).toHaveAttribute("data-mode", mode);
      if (yaw !== undefined)
        await expect(state).toHaveAttribute("data-yaw", String(yaw));
    }
    await checkpoint(2, "gold", "near", -9);
    await screen("left");
    await checkpoint(5, "blue", "near");
    await expect(state).toHaveAttribute("data-swaps", "1");
    await screen("blue");
    await checkpoint(9, "blue", "group", 0);
    await screen("group");
    await checkpoint(15, "gold", "idle", 0);
    await checkpoint(17, "gold", "idle", 0);
    await expect(state).toHaveAttribute("data-swaps", "0");
    await expect(page.getByLabel("Current frame")).toHaveValue("120");
    await button("Reset viewer").click();
    await button("1:1").click();
    const session = await page.context().newCDPSession(page);
    await session.send("Performance.enable");
    const heap: number[] = [];
    async function sampleHeap() {
      const metrics = await session.send("Performance.getMetrics");
      heap.push(
        metrics.metrics.find((m) => m.name === "JSHeapUsedSize")!.value,
      );
    }
    await button("Play").click();
    const rate = page.evaluate(async () => {
      const start = performance.now();
      let last = "",
        frames = 0;
      const el = document.querySelector<HTMLInputElement>(
        '[aria-label="Current frame"]',
      )!;
      while (performance.now() - start < 3000) {
        await new Promise(requestAnimationFrame);
        if (el.value !== last) {
          frames++;
          last = el.value;
        }
      }
      return (frames * 1000) / (performance.now() - start);
    });
    for (let i = 0; i < 30; i++) {
      await sampleHeap();
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    console.log(
      "1:1 observed frames/s",
      await rate,
      "Sampled peak JS heap bytes",
      Math.max(...heap),
    );
    await button("Pause").click();
    await button("Fit").click();
    const warm = await build();
    await button("Projects").click();
    await button("Duplicate current").click();
    await page.getByLabel("Campaign title").fill("AUREL · Blue Hour · 3D");
    await button("Make copy").click();
    await expect(page).not.toHaveURL(gold);
    await ready();
    await product.selectOption("blue");
    await button("Save").click();
    await expect(page.getByText("Rev 02", { exact: true })).toBeVisible();
    const blue = page.url();
    const start = Date.now();
    await page.reload();
    await ready();
    console.log(
      "Reload ms",
      Date.now() - start,
      blue,
      "Blue source",
      source(blue),
    );
    await expect(product).toHaveValue("blue");
    const base = snapshot(blue);
    const cool = await build();
    await seek(120);
    await button("Simulate viewer").click();
    await page.getByLabel("Viewer proximity").fill("1");
    await button("Swipe →").click();
    await expect(state).toHaveAttribute("data-variant", "gold");
    await art.focus();
    for (let i = 0; i < 6; i++) await page.keyboard.press("d");
    await screen("right");
    const after = await build();
    expect(cool).not.toEqual(after);
    for (const name of ["video.mp4", "poster.webp", "lighting.rgb"]) {
      const bytes = readFileSync(join(cool, name));
      expect(bytes.equals(readFileSync(join(after, name))), name).toBe(true);
      expect(bytes.equals(readFileSync(join(warm, name))), name).toBe(false);
    }
    expect(snapshot(blue)).toEqual(base);
    expect(snapshot(gold)).toEqual(first);
    await page.goto(gold);
    await ready();
    await expect(product).toHaveValue("gold");
    execFileSync("bun", ["test", "./tests/m6.integration.ts"], {
      env: {
        ...process.env,
        M6_SOURCE: source(blue),
        M6_PACKAGE: cool,
        M6_AFTER: after,
      },
      stdio: "inherit",
      timeout: 165000,
    });
  });
