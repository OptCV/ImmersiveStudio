import { start } from "../src/server/demo";
import { mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";
const workspace = mkdtempSync(resolve("node_modules", "browser workspace "));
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
    { stdout: "inherit", stderr: "inherit" },
  );
  process.exitCode = await command.exited;
} finally {
  await stop();
  rmSync(workspace, { recursive: true, force: true });
}
