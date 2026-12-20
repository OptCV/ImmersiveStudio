import { expect, test } from "@playwright/test";
test("local service with retry", async ({ page }) => {
  await page.route("**/api/health", (route) => route.abort(), { times: 1 });
  await page.goto("/");
  await page.getByRole("button", { name: /Retry/ }).click();
  await expect(page.getByText("Local online")).toBeVisible();
});
