import { test, expect } from "@playwright/test";
test("focused 2D simulation, drag, wheel, dwell, leave, reset and replay", async ({
  page,
}) => {
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const art = page.locator(".art");
  const frame = page.getByLabel("Current frame");
  await frame.fill("120");
  await frame.press("Enter");
  const pixels = () => art.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const before = await pixels();
  await button("Simulate viewer").click();
  const state = page.getByLabel("Viewer state");
  await expect(art).toBeFocused();
  await page.keyboard.press("d");
  await expect(state).toHaveAttribute("data-yaw", "1.8");
  await page.keyboard.press("w");
  await expect(page.getByLabel("Viewer height")).toHaveValue("0.45");
  const b = (await art.boundingBox())!;
  const y = b.y + b.height * 0.5;
  await page.mouse.move(b.x + b.width * 0.8, y);
  await expect
    .poll(async () => Number(await state.getAttribute("data-yaw")))
    .toBeGreaterThan(9);
  await page.mouse.wheel(0, -100);
  await expect(page.getByLabel("Viewer proximity")).toHaveValue("0.05");
  for (let i = 0; i < 12; i++) await page.keyboard.press("=");
  await expect(state).toHaveAttribute("data-mode", "near");
  // A focus change during capture must disarm the drag, even on refocus.
  await page.mouse.down();
  await frame.focus();
  await art.focus();
  await page.mouse.move(b.x + 0.2 * b.width, y);
  await page.mouse.up();
  await expect(state).toHaveAttribute("data-swaps", "0");
  await page.mouse.move(b.x + b.width * 0.8, y);
  await page.mouse.down();
  await page.mouse.move(b.x + 0.2 * b.width, y);
  await page.mouse.up();
  await expect(state).toHaveAttribute("data-variant", "blue");
  await page.keyboard.down("h");
  await page.keyboard.down("h");
  await page.keyboard.up("h");
  await expect(page.getByLabel("Viewer event")).toHaveText("raise accepted");
  await page.screenshot({ path: "proofs/interaction-2d.png" });
  await page.keyboard.down("g");
  await page.keyboard.down("g");
  await page.keyboard.up("g");
  await expect(state).toHaveAttribute("data-mode", "group");
  await page.keyboard.press("q");
  await expect(state).toHaveAttribute("data-swaps", "1");
  await page.keyboard.press("p");
  await expect(state).toHaveAttribute("data-mode", "idle");
  expect((await pixels()) === before).toBe(true);
  await frame.focus();
  await page.keyboard.press("p");
  await expect(state).toHaveAttribute("data-mode", "idle");
  await art.focus();
  await page.keyboard.press("Shift+p");
  await expect(state).toHaveAttribute("data-mode", "idle");
  await page.keyboard.press("r");
  await expect(state).toHaveAttribute("data-swaps", "0");
  await button("Replay 120").click();
  await expect(state).toHaveAttribute("data-seq", "17", { timeout: 8500 });
  await expect(frame).toHaveValue("120");
  expect((await pixels()) === before).toBe(true);
  await button("Reset viewer").click();
  await art.click();
  await page.keyboard.press("ArrowRight");
  await expect(frame).toHaveValue("121");
});
