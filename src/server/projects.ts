import { Hono } from "hono";
import { z } from "zod";
import { fileAsset } from "../core/schema";
import { ProjectStore, StoreError } from "./store";
import { maxUpload } from "./images";

const expectedRevision = z.int().positive();
const title = z.string().trim().min(1).max(160);
export function projectRoutes(store: ProjectStore, origin: string) {
  const api = new Hono();
  let decoding = false;
  api.use("*", async (c, next) => {
    // A non-simple header requires a same-origin caller. No cross-origin preflight is enabled.
    if (
      c.req.header("X-Studio") !== "editor" ||
      (c.req.method !== "GET" && c.req.header("Origin") !== origin)
    )
      return c.json({ error: "Open this project in local Studio." }, 403);
    if (c.req.method !== "GET") {
      const image = /\/(assets|models|stills)$/.test(c.req.path);
      const size = Number(c.req.header("Content-Length"));
      if (
        !Number.isSafeInteger(size) ||
        size < 1 ||
        size > (image ? maxUpload : 512 * 1024)
      )
        return c.json({ error: "Upload exceeds the limit or is empty." }, 413);
      if (!image && c.req.header("Content-Type") !== "application/json")
        return c.json({ error: "Expected JSON." }, 415);
    }
    c.header("Cache-Control", "no-store");
    c.header("X-Content-Type-Options", "nosniff");
    await next();
  });
  api.onError((error, c) => {
    if (error instanceof StoreError)
      return c.json({ error: error.message }, error.status);
    if (error instanceof z.ZodError) {
      const issue = error.issues[0];
      return c.json(
        { error: "Invalid " + issue.path.join(".") + " · " + issue.message },
        400,
      );
    }
    if (error instanceof SyntaxError)
      return c.json({ error: "Invalid JSON." }, 400);
    if ("code" in error)
      return c.json(
        {
          error:
            "Cannot access local revision. Check disk space and permissions, then retry.",
        },
        500,
      );
    return c.json({ error: error.message }, 400);
  });
  api.get("/", (c) => c.json(store.list()));
  api.post("/", async (c) => c.json(store.create(await c.req.json()), 201));
  api.get("/:id", (c) => c.json(store.get(c.req.param("id"))));
  api.put("/:id", async (c) => {
    const body = z
      .strictObject({ expectedRevision, source: z.unknown() })
      .parse(await c.req.json());
    return c.json(
      store.save(c.req.param("id"), body.expectedRevision, body.source),
    );
  });
  api.post("/:id/duplicate", async (c) => {
    const body = z
      .strictObject({ expectedRevision, title, source: z.unknown().optional() })
      .parse(await c.req.json());
    return c.json(
      store.duplicate(
        c.req.param("id"),
        body.expectedRevision,
        body.title,
        body.source,
      ),
      201,
    );
  });
  api.post("/:id/models", async (c) => {
    if (decoding) return c.json({ error: "Wait for the current import." }, 429);
    decoding = true;
    try {
      const key = await store.stageModel(
        c.req.param("id"),
        fileAsset.shape.credit.parse(c.req.query("credit")),
        new Uint8Array(await c.req.arrayBuffer()),
      );
      return c.json(key, 201);
    } finally {
      decoding = false;
    }
  });
  api.post("/:id/stills", async (c) =>
    c.json(
      await store.stageStill(
        c.req.param("id"),
        c.req.query("key") ?? "",
        new Uint8Array(await c.req.arrayBuffer()),
      ),
      201,
    ),
  );
  api.get("/:id/models/:key", async (c) => {
    const still = c.req.query("still") === "1";
    const bytes = await store.model(
      c.req.param("id"),
      c.req.param("key"),
      z.coerce.number().int().nonnegative().parse(c.req.query("revision")),
      still,
    );
    return new Response(bytes, {
      headers: {
        "Content-Type": still ? "image/png" : "model/gltf-binary",
        "Cache-Control": "no-store",
      },
    });
  });
  api.post("/:id/assets", async (c) => {
    if (decoding)
      return c.json(
        { error: "An image is being processed. Retry shortly." },
        429,
      );
    const usage = fileAsset.shape.usage.parse(c.req.query("usage"));
    const credit = fileAsset.shape.credit.parse(c.req.query("credit"));
    decoding = true;
    try {
      const buffer = new Uint8Array(await c.req.arrayBuffer());
      return c.json(
        await store.stage(
          c.req.param("id"),
          usage,
          credit,
          c.req.header("Content-Type") ?? "",
          buffer,
        ),
        201,
      );
    } finally {
      decoding = false;
    }
  });
  api.get("/:id/assets/:key", (c) => {
    const revision = z.coerce
      .number()
      .int()
      .nonnegative()
      .parse(c.req.query("revision"));
    const bytes = store.image(c.req.param("id"), c.req.param("key"), revision);
    return new Response(bytes, {
      headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
    });
  });
  return api;
}
