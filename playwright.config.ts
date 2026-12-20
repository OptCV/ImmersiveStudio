import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:5173";
export default defineConfig({
  testDir: "./browser",
  workers: 1,
  reporter: "list",
  use: {
    baseURL,
    channel:
      process.env.STUDIO_BROWSER ||
      (process.platform === "win32" ? "msedge" : undefined),
  },
});
