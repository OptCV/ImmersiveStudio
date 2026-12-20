import { expect, test } from "bun:test";
import {
  mkdtempSync,
  rmSync,
  readFileSync,
  unlinkSync,
  symlinkSync,
  mkdirSync,
} from "node:fs";
import { PNG } from "pngjs";
import { prepareImage } from "../src/server/images";
import { resolve } from "node:path";
import { address, origin, serveLocal } from "../src/server/api";
import { ProjectStore } from "../src/server/store";
import type { Source } from "../src/core/source";
import warm from "../examples/briefs/golden-hour.json";

function fixture() {
  const data = Buffer.alloc(12 * 10 * 4, 0xff);
  for (let i = 0; i < 12; i++) data[i * 4 + 3] = 0;
  return PNG.sync.write({ width: 12, height: 10, data });
}
test("real upload, original bytes and working copy, missing file and invalid upload", async () => {
  const dir = mkdtempSync(resolve("node_modules", "upload test "));
  const store = new ProjectStore(dir);
  const server = serveLocal(false, store);
  try {
    const doc = store.create(warm);
    const id = doc.campaign.id;
    const url =
      "http://127.0.0.1:" +
      server.port +
      "/api/projects/" +
      id +
      "/assets?usage=subject&credit=Local%20test";
    const headers = {
      Host: address,
      Origin: origin,
      "Content-Type": "image/png",
      "X-Studio": "editor",
    };
    const body = fixture();
    expect(
      (
        await fetch(url, {
          method: "POST",
          headers: { ...headers, "X-Studio": "" },
          body,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await fetch(url, {
          method: "POST",
          headers: { ...headers, Origin: "https://example.org" },
          body,
        })
      ).status,
    ).toBe(403);
    expect(
      (await fetch(url, { method: "POST", headers, body: "<svg/>" })).status,
    ).toBe(400);
    const response = await fetch(url, { method: "POST", headers, body });
    expect(response.status).toBe(201);
    const asset = await response.json();
    expect(asset).toMatchObject({ width: 12, height: 9 });
    doc.campaign.assets.push(asset);
    Object.assign(
      doc.scene.elements.find((el) => el.id === "hero")!,
      { assetId: asset.id },
    );
    const updated = store.save(id, 1, doc);
    const root = resolve(store.root, id);
    const head = JSON.parse(
      readFileSync(resolve(root, "current.json"), "utf8"),
    );
    const revision = resolve(root, head.folder);
    expect(readFileSync(resolve(revision, asset.original))).toEqual(body);
    expect(store.get(id)).toEqual(updated);
    const copy = store.duplicate(id, 2, "Test copy");
    unlinkSync(resolve(revision, asset.path));
    expect(() => store.get(id)).toThrow("Missing project file");
    expect(store.get(copy.campaign.id)).toEqual(copy);
    expect(() => store.get("../examples")).toThrow();
  } finally {
    await server.stop(true);
    rmSync(dir, { recursive: true, force: true });
  }
});
test("PNG, JPEG and WebP decode with MIME and alpha checks", async () => {
  const png = fixture();
  const jpg = await new Bun.Image(png).jpeg().buffer();
  const webp = await new Bun.Image(png).webp({ lossless: true }).buffer();
  expect((await prepareImage(jpg, "background", "image/jpeg")).width).toBe(12);
  expect((await prepareImage(webp, "subject", "image/webp")).height).toBe(9);
  await expect(prepareImage(jpg, "subject", "image/jpeg")).rejects.toThrow(
    "transparent",
  );
  await expect(prepareImage(png, "subject", "image/jpeg")).rejects.toThrow(
    "matching",
  );
  await expect(
    prepareImage(Buffer.alloc(12 * 1024 * 1024 + 1), "subject", "image/png"),
  ).rejects.toThrow("12 MiB");
});
test("workspace refuses a project directory junction", () => {
  const dir = mkdtempSync(resolve("node_modules", "link test "));
  try {
    const other = resolve(dir, "other");
    mkdirSync(other);
    symlinkSync(other, resolve(dir, "projects"), "junction");
    expect(() => new ProjectStore(dir)).toThrow("Linked paths");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("create, save, restart, duplicate, reject stale and interrupted commits in path with spaces", async () => {
  const dir = mkdtempSync(resolve("node_modules", "studio test "));
  let interrupt = false;
  const start = () =>
    serveLocal(
      false,
      new ProjectStore(dir, () => {
        if (interrupt) throw Error("simulated power loss");
      }),
    );
  let server = start();
  const headers = {
    Host: address,
    Origin: origin,
    "Content-Type": "application/json",
    "X-Studio": "editor",
  };
  const request = (path = "", method = "GET", body?: unknown) =>
    fetch("http://127.0.0.1:" + server.port + "/api/projects" + path, {
      method,
      headers,
      body: JSON.stringify(body),
    });
  try {
    const created = await request("", "POST", warm);
    expect(created.status).toBe(201);
    const source = (await created.json()) as Source;
    const path = "/" + source.campaign.id;
    source.campaign.title = "First edit";
    const save = () =>
      request(path, "PUT", {
        expectedRevision: source.campaign.revision,
        source,
      });
    expect((await save()).status).toBe(200);
    expect((await save()).status).toBe(409);
    await server.stop(true);
    server = start();
    const opened = (await (await request(path)).json()) as Source;
    expect(opened.campaign).toMatchObject({ title: "First edit", revision: 2 });
    const copy = (await (
      await request(path + "/duplicate", "POST", {
        title: "Second",
        expectedRevision: 2,
      })
    ).json()) as Source;
    expect(copy.campaign.id).not.toBe(source.campaign.id);
    expect(copy.campaign.revision).toBe(1);
    source.campaign.revision = 2;
    source.campaign.title = "Interrupted";
    interrupt = true;
    expect((await save()).status).toBe(500);
    interrupt = false;
    await server.stop(true);
    server = start();
    expect(await (await request(path)).json()).toEqual(opened);
    expect((await save()).status).toBe(200);
    expect(await (await request("/" + copy.campaign.id)).json()).toEqual(copy);
    expect(await (await request()).json()).toHaveLength(2);
  } finally {
    await server.stop(true);
    rmSync(dir, { recursive: true, force: true });
  }
});
