import { start } from "../src/server/demo";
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
}
