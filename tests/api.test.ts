import { expect, test } from "bun:test";
import { address, origin, serveLocal } from "../src/server/api";
import { ProjectStore } from "../src/server/store";
import { mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";
test("export requires a saved revision, a same-origin editor and allowlisted settings", async () => {
  const dir = mkdtempSync(resolve("node_modules", "build requests "));
  const server = serveLocal(false, new ProjectStore(dir));
  try {
    const base = "http://127.0.0.1:" + server.port + "/api/";
    const url = base + "projects/reference/builds";
    const headers = {
      Host: address,
      Origin: origin,
      "X-Studio": "editor",
      "Content-Type": "application/json",
    };
    const post = (body: unknown, h = headers) =>
      fetch(url, { headers: h, method: "POST", body: JSON.stringify(body) });
    const body = { revision: 1, mode: "hybrid" };
    expect((await post(body, { ...headers, "X-Studio": "" })).status).toBe(403);
    expect(
      (await post(body, { ...headers, Origin: "https://example.com" })).status,
    ).toBe(403);
    expect((await post({ ...body, encoder: "outside" })).status).toBe(400);
    expect((await post({ ...body, revision: 2 })).status).toBe(400);
    expect(
      (await fetch(base + "jobs/unknown", { headers: { Host: address } }))
        .status,
    ).toBe(403);
    expect(
      (await fetch(base + "jobs/unknown/campaign.json", { headers })).status,
    ).toBe(404);
  } finally {
    await server.stop(true);
    rmSync(dir, { recursive: true, force: true });
  }
});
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
