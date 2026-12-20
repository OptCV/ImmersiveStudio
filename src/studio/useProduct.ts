import { useLayoutEffect, useRef, useState } from "react";
import type { Campaign } from "../core/schema";
import type { ModelPass } from "../render/models";
import { sheet } from "../render/paint";

export function useProduct(c: Campaign, saved: Campaign) {
  const pass = useRef<Pick<ModelPass, "frame"> | undefined>(undefined);
  const stills = useRef<Pick<ModelPass, "frame"> | undefined>(undefined);
  const [ready, loaded] = useState("");
  const [error, warn] = useState("");
  const p = c.product;
  const key = p ? p.models.gold.id + p.models.blue.id : "";
  useLayoutEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    loaded("");
    warn("");
    if (!p) return;
    const entries = Object.values(p.models);
    function fallback(message = "WebGL 2 unavailable") {
      if (signal.aborted) return;
      pass.current = undefined;
      owned?.dispose();
      warn(message + " · still fallback only. Reload to retry.");
    }
    async function fetchAsset(id: string, still: boolean) {
      const rev = Object.values(saved.product?.models ?? {}).some(
        (a) => a.id === id,
      )
        ? saved.revision
        : 0;
      const response = await fetch(
        "/api/projects/" +
          c.id +
          "/models/" +
          id +
          "?revision=" +
          rev +
          "&still=" +
          Number(still),
        { signal, headers: { "X-Studio": "editor" } },
      );
      if (!response.ok)
        throw Error("Model unavailable. Check the saved revision and retry.");
      return response;
    }
    let owned: ModelPass | undefined;
    async function load() {
      const images = new Map<string, HTMLCanvasElement>();
      for (const a of entries) {
        const bitmap = await createImageBitmap(
          await (await fetchAsset(a.id, true)).blob(),
        );
        const ctx = sheet(bitmap.width, bitmap.height);
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        images.set(a.id, ctx.canvas);
      }
      signal.throwIfAborted();
      stills.current = { frame: (id) => images.get(id)! };
      try {
        const data = new Map<string, ArrayBuffer>();
        for (const a of entries)
          data.set(a.id, await (await fetchAsset(a.id, false)).arrayBuffer());
        const { createModelPass } = await import("../render/models");
        signal.throwIfAborted();
        const renderer = await createModelPass(data, () => fallback());
        owned = renderer;
        if (signal.aborted) {
          owned.dispose();
          return;
        }
        pass.current = {
          frame(id, yaw) {
            try {
              return renderer.frame(id, yaw);
            } catch {
              fallback();
              return images.get(id)!;
            }
          },
        };
      } catch (e) {
        fallback(e instanceof Error ? e.message : "3D unavailable");
      }
      if (!signal.aborted) loaded(key);
    }
    void load().catch((e) => {
      if (!signal.aborted) warn(e.message);
    });
    return () => {
      controller.abort();
      owned?.dispose();
      pass.current = undefined;
      stills.current = undefined;
    };
  }, [key]);
  return { pass, stills, ready: !!key && ready === key, error };
}
