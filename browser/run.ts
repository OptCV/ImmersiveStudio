import { start } from "../src/server/demo";
import { mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";
const keep = process.env.STUDIO_M6 === "demo";
const workspace = keep
  ? resolve(process.env.STUDIO_WORKSPACE || "workspace")
  : mkdtempSync(resolve("node_modules", "browser workspace "));
process.env.STUDIO_WORKSPACE = workspace;
const stop = await start();
try {
  const command = Bun.spawn(
    [
      "node",
      "node_modules/@playwright/test/cli.js",
      "test",
      ...process.argv.slice(2),
    ],
    {
      stdout: "inherit",
      stderr: "inherit",
      env: { ...process.env, STUDIO_WORKSPACE: workspace },
    },
  );
  process.exitCode = await command.exited;
} finally {
  await stop();
  if (!keep) rmSync(workspace, { recursive: true, force: true });
}
