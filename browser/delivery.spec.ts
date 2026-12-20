import { test, expect } from "@playwright/test";
test("saved cue edits and flat export controls", async ({ page }) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await button("Edit a copy").click();
  await page.getByLabel("Campaign title").fill("Delivery check");
  await button("Make copy").click();
  await expect(page.locator("h1")).toHaveText("Delivery check");
  async function cue() {
    if (!(await button("Bottle glint wall").isVisible()))
      await button("Environmental Lighting").click();
    await button("Bottle glint wall").click();
  }
  await cue();
  const level = page.getByLabel("Cue level (%)");
  await level.fill("38");
  await level.press("Enter");
  await page.getByLabel("Target edge").selectOption("left");
  await page.screenshot({ path: "proofs/cue-edit.png" });
  await button("Export").click();
  await expect(button("Build package")).toBeDisabled();
  await button("Close export").click();
  await button("Save").click();
  await expect(page.locator(".revision")).toHaveText("Rev 02");
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Delivery check");
  await cue();
  await expect(level).toHaveValue("38");
  await expect(page.getByLabel("Target edge")).toHaveValue("left");
  await button("Export").click();
  const tools = (await (await page.request.get("/api/health")).json())
    .missingOptional;
  if (tools.length) {
    await button("Build package").click();
    await expect(page.locator(".delivery [role=alert]")).toContainText("_PATH");
  } else {
    await button("Build package").click();
    await expect(page.locator(".delivery progress")).toBeVisible();
    await button("Cancel export").click();
    await expect(page.locator(".delivery [role=alert]")).toContainText(
      "canceled",
      { timeout: 15000 },
    );
  }
  await button("Flattened MP4").click();
  await page.getByLabel("Framing").selectOption("crop");
  await page.getByLabel("Final lighting").selectOption("ambient");
  await page.locator(".delivery input[type=file]").setInputFiles({
    name: "invalid.mp4",
    mimeType: "video/mp4",
    buffer: Buffer.from("bad"),
  });
  await button("Build package").click();
  await expect(page.locator(".delivery [role=alert]")).toContainText(
    "Select an MP4",
  );
  await page.screenshot({ path: "proofs/export-dialog.png" });
  await button("Close export").click();
});
