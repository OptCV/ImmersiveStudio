import { test, expect } from "@playwright/test";
test("review layouts and loop contact sheet", async ({ page }) => {
  page.on("pageerror", (error) => console.error(error));
  page.on("requestfailed", (request) =>
    console.log(request.url(), request.failure()),
  );
  await page.goto("/");
  await expect(page.getByText("Local online")).toBeVisible();
  for (const [width, height] of [
    [1366, 768],
    [1920, 1080],
    [390, 844],
    [1093, 614],
  ]) {
    await page.setViewportSize({ width, height });
    const art = page.getByLabel("Clean artwork", { exact: true });
    await expect(art).toBeInViewport({ ratio: 1 });
    await expect(
      page.getByRole("button", { name: "Play", exact: true }),
    ).toBeInViewport();
    await page.screenshot({ path: "proofs/studio-" + width + ".png" });
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  const tiles: string[] = [];
  for (const f of [0, 120, 165, 180, 255, 345, 359]) {
    const input = page.getByLabel("Current frame");
    await input.fill(String(f));
    await input.press("Enter");
    await expect(page.getByRole("slider")).toHaveValue(String(f));
    await page
      .locator("main")
      .screenshot({ path: "proofs/frame-" + f + ".png" });
    if ([0, 120, 180, 255, 359].includes(f)) {
      const wall = page.locator(".wall");
      const box = (await wall.boundingBox())!;
      const data = await page.screenshot({
        clip: { ...box, x: box.x + (box.width - 384) / 2, width: 384 },
      });
      const time = await page.locator(".readout strong").innerText();
      tiles.push(
        '<figure><img src="data:image/png;base64,' +
          data.toString("base64") +
          '"><figcaption>F' +
          String(f).padStart(3, "0") +
          " &nbsp; · &nbsp; " +
          time +
          "</figcaption></figure>",
      );
    }
  }
  const sheet = await page.context().newPage();
  await sheet.setViewportSize({ width: 1660, height: 530 });
  await sheet.setContent(
    "<style>body{background:#17171b;color:#fff;font:16px Segoe UI;padding:16px}section{display:flex;gap:12px}figure{margin:0;width:312px}img{width:100%}figcaption{color:#cbc1e9;font:14px Consolas;margin-top:8px}</style><p>AUREL · Golden Hour &nbsp; / &nbsp; Rev 01 &nbsp; / &nbsp; Source preview · Cinematic simulation · 30 fps</p><section>" +
      tiles.join("") +
      "</section>",
  );
  await sheet.screenshot({ path: "proofs/contact-sheet.png" });
  await sheet.close();
});
