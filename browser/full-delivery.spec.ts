import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";

// Run explicitly with the media tools. The normal browser suite also works without them.
if (process.env.STUDIO_TEST_DELIVERY === "1")
  test("review a full loop, import both landscape fits and rebuild saved footage", async ({
    page,
  }, testInfo) => {
    test.setTimeout(360_000);
    await page.goto("/");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const art = page.locator(".art");
    const pixels = () => art.evaluate((c: HTMLCanvasElement) => c.toDataURL());
    await expect(page.getByLabel("Current frame")).toHaveValue("180");
    const before = await pixels();
    const source = ["campaign.json", "scene.json", "cues.json"].map((name) =>
      join("examples", "aurel", name),
    );
    const authored = source.map((path) => readFileSync(path));
    // Use a separate cache so an unchanged export cannot mask a render regression.
    const baseline = execFileSync(
      "bun",
      ["run", "build-ad", "./examples/aurel", "--lighting", "hybrid"],
      {
        env: {
          ...process.env,
          STUDIO_WORKSPACE: testInfo.outputPath("baseline"),
        },
        encoding: "utf8",
        timeout: 150_000,
      },
    )
      .trim()
      .split(/\r?\n/)
      .at(-1)!;
    await button("Simulate viewer").click();
    await page.getByLabel("Viewer position").fill("1");
    await page.getByLabel("Viewer proximity").fill("1");
    expect((await pixels()) !== before).toBe(true);
    await button("Export").click();
    const dialog = page.getByRole("dialog", { name: "Export campaign" });
    const video = dialog.locator("video");
    async function build(kind: string, width: number, height: number) {
      await button("Build package").click();
      await expect(dialog.getByRole("alert").or(video)).toBeVisible({
        timeout: 150_000,
      });
      await expect(dialog.getByRole("alert")).toHaveCount(0);
      await expect(dialog.locator("h3")).toContainText(kind);
      await expect(dialog.locator("section")).toContainText("360 frames");
      await expect(video).toHaveJSProperty("videoWidth", width);
      await expect(video).toHaveJSProperty("videoHeight", height);
      await expect(video).toHaveJSProperty("duration", 12);
      await dialog
        .getByAltText("Wall proof")
        .evaluate((img: HTMLImageElement) => img.decode());
      return dialog.locator("code").innerText();
    }
    const dir = await build("layered", 1080, 1920);
    expect(dir).not.toBe(baseline);
    for (const file of [
      "video.mp4",
      "lighting.rgb",
      "poster.webp",
      "../proofs/approval.png",
    ])
      expect(
        readFileSync(join(dir, file)).equals(
          readFileSync(join(baseline, file)),
        ),
        file,
      ).toBe(true);
    source.forEach((path, i) =>
      expect(readFileSync(path).equals(authored[i])).toBe(true),
    );
    const original = join(dir, "video.mp4");
    const bytes = readFileSync(original);
    await video.evaluate((v: HTMLVideoElement) => v.play());
    await expect
      .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), {
        timeout: 16_000,
        intervals: [100],
      })
      .toBeGreaterThan(11.5);
    await expect
      .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeLessThan(2);
    await video.evaluate(async (v: HTMLVideoElement) => {
      v.pause();
      v.currentTime = 6;
      await new Promise<void>((resolve) =>
        v.addEventListener("seeked", () => resolve(), { once: true }),
      );
    });
    await video.screenshot({ path: "proofs/clean-peak.png" });
    await button("Flattened MP4").click();
    await dialog.getByLabel("Video", { exact: true }).setInputFiles(original);
    await dialog.getByLabel("Display").selectOption("landscape");
    await dialog.getByLabel("Final lighting").selectOption("cinematic");
    for (const fit of ["contain", "crop"]) {
      await dialog.getByLabel("Framing").selectOption(fit);
      const result = await build("flattened", 1920, 1080);
      const source = join(result, "..", "source");
      expect(
        readFileSync(join(source, "originals/master.mp4")).equals(bytes),
      ).toBe(true);
      expect(
        JSON.parse(readFileSync(join(source, "campaign.json"), "utf8")).fit,
      ).toBe(fit);
      copyFileSync(
        join(result, "../proofs/approval.png"),
        "proofs/" + fit + ".png",
      );
      const rgb = readFileSync(join(result, "lighting.rgb"));
      expect(rgb.length).toBe(108000);
      expect(rgb[0]).toBe(0);
      expect(rgb[180 * 300]).toBeGreaterThan(rgb[120 * 300]);
      expect(rgb[180 * 300]).toBeGreaterThan(rgb[240 * 300]);
      expect(rgb[359 * 300]).toBe(0);
      const log = execFileSync("bun", ["run", "build-ad", source], {
        env: { ...process.env, STUDIO_WORKSPACE: join(result, "../../..") },
        encoding: "utf8",
        timeout: 90_000,
      });
      const rebuilt = log.trim().split(/\r?\n/).at(-1)!;
      expect(dirname(dirname(rebuilt))).toBe(dirname(dirname(result)));
      expect(rebuilt).not.toBe(result);
      const files = (path: string) =>
        JSON.parse(readFileSync(join(path, "manifest.json"), "utf8")).files;
      expect(files(rebuilt)).toEqual(files(result));
    }
    expect(readFileSync(original).equals(bytes)).toBe(true);
    await button("Saved campaign").click();
    await expect(dialog).toContainText("Golden Hour · Rev 1");
    await button("Close export").click();
    await button("Reset viewer").click();
    expect((await pixels()) === before).toBe(true);
  });
