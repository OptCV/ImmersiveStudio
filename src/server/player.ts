import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { statSync } from "node:fs";
import { Hono } from "hono";
import { z } from "zod";
import { packageId } from "../core/manifest";
import { handleShutdown } from "./shutdown";
import { Installation } from "./installation";
import { simulation } from "./simulation";
import { read, within } from "./files";

const address = "127.0.0.1:5174",
  origin = "http://" + address;
function movie(file: string, size: number, range?: string) {
  const headers = new Headers({
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
  });
  const stream = Bun.file(file);
  if (!range) return new Response(stream, { headers });
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  const invalid = () =>
    new Response(null, {
      status: 416,
      headers: { "Content-Range": "bytes */" + size },
    });
  if (!match || (!match[1] && !match[2])) return invalid();
  const from = match[1]
    ? Number(match[1])
    : Math.max(0, size - Number(match[2]));
  const to =
    match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (from > to) return invalid();
  headers.set("Content-Range", "bytes " + from + "-" + to + "/" + size);
  headers.set("Content-Length", String(to - from + 1));
  return new Response(stream.slice(from, to + 1), { status: 206, headers });
}

const html =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Immersive Player</title><link rel="stylesheet" href="/review.css"></head><body><div id="root"></div><script type="module" src="/review.js"></script></body></html>';

export function playerApi(install: Installation) {
  const app = new Hono();
  app.onError((_, c) =>
    c.json(
      { error: "Package unavailable. Check the installation and retry." },
      400,
    ),
  );
  app.use("*", async (c, next) => {
    if (
      c.req.header("Host") !== address ||
      (c.req.header("Origin") && c.req.header("Origin") !== origin)
    )
      return c.text("Local Player only", 403);
    c.header(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'",
    );
    c.header("Permissions-Policy", "camera=(), microphone=()");
    c.header("Cache-Control", "no-store");
    c.header("X-Content-Type-Options", "nosniff");
    await next();
  });
  app.get("/", (c) => c.html(html));
  for (const name of ["review.js", "review.css"])
    app.get(
      "/" + name,
      () =>
        new Response(Bun.file(join(import.meta.dir, name)), {
          headers: {
            "Content-Type": name.endsWith(".js")
              ? "text/javascript"
              : "text/css",
          },
        }),
    );
  app.get("/api/health", (c) =>
    c.json({
      service: "Immersive Player",
      format: "1.0.0",
      simulation: true,
      physicalOutput: false,
    }),
  );
  app.get("/api/player", (c) =>
    c.json({ choices: [...install.choices.keys()], warning: install.warning }),
  );
  app.post("/api/player/activate", async (c) => {
    if (
      c.req.header("Origin") !== origin ||
      c.req.header("X-Player") !== "review"
    )
      return c.text("Open Player locally", 403);
    if (c.req.header("Content-Type") !== "application/json")
      return c.text("Expected JSON", 415);
    const { id } = z.strictObject({ id: packageId }).parse(await c.req.json());
    await install.activate(id);
    return c.json({ ok: true });
  });
  app.get("/api/packages/:id", (c) => {
    const m = install.choices.get(c.req.param("id"));
    return m ? c.json(m) : c.notFound();
  });
  app.get("/api/packages/:id/files/:file", (c) => {
    const { id, file } = c.req.param();
    const m = install.choices.get(id);
    const item = m?.files.find((x) => x.path === file);
    if (!item) return c.notFound();
    const dir = within(install.root, id);
    const path = within(dir, file);
    if (statSync(path).size !== item.bytes) return c.notFound();
    if (file === "video.mp4")
      return movie(path, item.bytes, c.req.header("Range"));
    const bytes = read(dir, file, item.bytes);
    if (createHash("sha256").update(bytes).digest("hex") !== item.sha256)
      return c.notFound();
    if (c.req.header("If-None-Match") === '"' + item.sha256 + '"')
      return new Response(null, { status: 304 });
    return new Response(bytes, {
      headers: {
        "Content-Type":
          file === "poster.webp" ? "image/webp" : "application/octet-stream",
      },
    });
  });
  const device = simulation(install, origin);
  app.route("/api/simulation", device.api);
  return { app, close: device.close };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (
    args.pop() !== "--simulate" ||
    args.length > 1 ||
    args[0]?.startsWith("--")
  )
    throw Error("Use play-ad [package-directory] --simulate");
  const install = new Installation(
    resolve(process.env.PLAYER_HOME || "workspace/player"),
  );
  await install.open(args[0]);
  const { app, close } = playerApi(install);
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 5174,
    maxRequestBodySize: 2048,
    fetch: app.fetch,
  });
  console.log("Immersive Player · simulation only · " + origin);
  if (install.warning) console.warn(install.warning);
  handleShutdown(async () => {
    close();
    await server.stop(true);
  });
}
