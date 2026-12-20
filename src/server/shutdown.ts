import { createInterface } from "node:readline";

export function handleShutdown(stop: () => Promise<void>) {
  let closing = false;
  async function close() {
    if (closing) return;
    closing = true;
    await stop();
    process.exit(0);
  }
  process.once("SIGINT", close);
  process.once("SIGTERM", close);
  if (process.stdin.isTTY) {
    console.log("Type q and press Enter to stop.");
    const input = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    input.on("SIGINT", close);
    input.on("line", (line) => {
      if (line.trim() === "q") void close();
    });
  }
}
