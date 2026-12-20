import { Hono } from "hono";
import { ProjectStore } from "./store";
import { projectRoutes } from "./projects";
import { version } from "../../package.json";

export const host = "127.0.0.1";
export const address = host + ":5173";
export const origin = "http://" + address;

export function health() {
  return {
    service: "Immersive Studio",
    version,
    formatVersion: "1.0.0",
    capabilities: {
      simulation: true,
      projects: true,
      physicalOutput: false,
      export: false,
    },
    missingOptional: ["ffmpeg", "ffprobe"].filter((name) => !Bun.which(name)),
  };
}

export function serveLocal(bundle = false, store = new ProjectStore()) {
  const app = new Hono();
  app.use("*", async (c, next) => {
    const source = c.req.header("Origin");
    if (
      c.req.header("Host") !== address ||
      (source !== undefined && source !== origin)
    )
      return c.text("Local Studio only", 403);
    c.header("Permissions-Policy", "camera=(), microphone=()");
    await next();
  });
  app.get("/api/health", (c) => c.json(health()));
  app.route("/api/projects", projectRoutes(store, origin));
  if (bundle) {
    app.get("/", () => new Response(Bun.file("dist/index.html")));
    app.get("/assets/:name", async (c) => {
      const name = c.req.param("name");
      if (!/^[\w-]+\.(js|css|woff2?)$/.test(name)) return c.notFound();
      const file = Bun.file("dist/assets/" + name);
      if (!(await file.exists())) return c.notFound();
      return new Response(file);
    });
    app.get(
      "/newsreader-license.txt",
      () => new Response(Bun.file("dist/newsreader-license.txt")),
    );
  }
  return Bun.serve({
    maxRequestBodySize: 13 * 1024 * 1024,
    hostname: host,
    port: bundle ? 5173 : 0,
    fetch: app.fetch,
  });
}
