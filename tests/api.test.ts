import { expect, test } from "bun:test";
import { address, origin, serveLocal } from "../src/server/api";
import { ProjectStore } from "../src/server/store";
import { mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";
test("health is read-only, simulation only and checks host and origin", async () => {
  const dir = mkdtempSync(resolve("node_modules", "health test "));
  const api = serveLocal(false, new ProjectStore(dir));
  try {
    const url = "http://127.0.0.1:" + api.port + "/api/health";
    const headers = { Host: address, Origin: origin };
    expect(await (await fetch(url, { headers })).json()).toMatchObject({
      formatVersion: "1.0.0",
      capabilities: { physicalOutput: false, simulation: true },
    });
    expect((await fetch(url)).status).toBe(403);
    expect(
      (
        await fetch(url, {
          headers: { ...headers, Origin: "https://example.org" },
        })
      ).status,
    ).toBe(403);
    expect((await fetch(url, { headers, method: "POST" })).status).toBe(404);
  } finally {
    await api.stop(true);
    rmSync(dir, { recursive: true, force: true });
  }
});
