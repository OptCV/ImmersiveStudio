import { Hono } from "hono";
import { z } from "zod";
import { createHash } from "node:crypto";
import { packageId } from "../core/manifest";
import { Simulator, update } from "../devices/simulator";
import { within, read } from "./files";
import type { Installation } from "./installation";
import type { Device } from "../devices/ddp";

export function simulation(
  install: Installation,
  origin: string,
  device?: Device,
) {
  const api = new Hono();
  let session:
    | { token: string; id: string; receiver: Simulator; expires: number }
    | undefined;
  let lit = false;
  function stop() {
    if (!session) return;
    session.receiver.stop();
    session = undefined;
    lit = false;
    try {
      device?.blackout();
    } catch {
      console.warn("DDP blackout failed. Check controller fallback.");
    }
  }
  const watchdog = setInterval(() => {
    if (!session) return;
    const now = performance.now();
    if (now >= session.expires || install.active !== session.id) stop();
    else if (!session.receiver.output(now).some(Boolean) && lit) {
      lit = false;
      try {
        device?.blackout();
      } catch {
        stop();
      }
    }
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
  api.post(device ? "/arm" : "/start", async (c) => {
    const body = await c.req.json();
    const { id } = device
      ? z
          .strictObject({
            id: packageId,
            instance: z.literal(device.info.instance),
          })
          .parse(body)
      : z.strictObject({ id: packageId }).parse(body);
    const manifest = install.choices.get(id);
    if (!manifest || id !== install.active || session)
      return c.text("Output unavailable", 409);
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
      receiver: new Simulator(manifest, bytes, device?.info.profile),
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
    if (device) {
      try {
        device.send(result.bytes);
        lit = result.bytes.some(Boolean);
      } catch {
        stop();
        return c.text("DDP unavailable. Check controller fallback.", 503);
      }
    }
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
    get armed() {
      return !!device && !!session;
    },
    stop,
    close() {
      clearInterval(watchdog);
      stop();
      device?.close();
    },
  };
}
