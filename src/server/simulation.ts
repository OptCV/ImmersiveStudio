import { Hono } from "hono";
import { z } from "zod";
import { createHash } from "node:crypto";
import { packageId } from "../core/manifest";
import { Simulator, update } from "../devices/simulator";
import { within, read } from "./files";
import type { Installation } from "./installation";

export function simulation(install: Installation, origin: string) {
  const api = new Hono();
  let session:
    | { token: string; id: string; receiver: Simulator; expires: number }
    | undefined;
  function stop() {
    session?.receiver.stop();
    session = undefined;
  }
  const watchdog = setInterval(() => {
    if (!session) return;
    const now = performance.now();
    if (now >= session.expires || install.active !== session.id) stop();
    else session.receiver.output(now);
  }, 250);
  watchdog.unref();
  api.use("*", async (c, next) => {
    if (
      c.req.header("Origin") !== origin ||
      c.req.header("X-Player") !== "review" ||
      c.req.header("Content-Type") !== "application/json"
    )
      return c.text("Open Player locally", 403);
    await next();
  });
  api.post("/start", async (c) => {
    const { id } = z.strictObject({ id: packageId }).parse(await c.req.json());
    const manifest = install.choices.get(id);
    if (!manifest || id !== install.active || session)
      return c.text("Simulator unavailable", 409);
    const bytes = read(
      within(install.root, id),
      "lighting.rgb",
      manifest.files[1].bytes,
    );
    if (
      createHash("sha256").update(bytes).digest("hex") !==
      manifest.files[1].sha256
    )
      return c.text("Track unavailable", 409);
    session = {
      token: crypto.randomUUID(),
      id,
      receiver: new Simulator(manifest, bytes),
      expires: performance.now() + 5000,
    };
    return c.json({ token: session.token });
  });
  api.post("/:action", async (c) => {
    const data = await c.req.json();
    const action = c.req.param("action");
    if (
      !session ||
      session.token !== c.req.header("X-Session") ||
      session.expires <= performance.now() ||
      session.id !== install.active
    )
      return c.text("Session expired", 409);
    if (action === "stop") {
      stop();
      return c.json({ ok: true });
    }
    if (action === "hold") {
      session.expires = performance.now() + 5000;
      return c.json({ ok: true });
    }
    if (action !== "frame") return c.notFound();
    const result = session.receiver.receive(
      update.parse(data),
      performance.now(),
    );
    if (!result) return c.text("Stale frame", 409);
    session.expires = performance.now() + 5000;
    return new Response(result.bytes.slice(), {
      headers: {
        "Content-Type": "application/octet-stream",
        "X-Light-Frame": String(result.frame),
        "X-Failed": String(result.failed),
      },
    });
  });
  return {
    api,
    close() {
      clearInterval(watchdog);
      stop();
    },
  };
}
