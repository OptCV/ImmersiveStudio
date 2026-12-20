import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import {
  bindImage,
  editable,
  files,
  reference,
  type Source,
} from "../core/source";
import { fileAsset, type FileAsset } from "../core/schema";
import { sheet } from "../render/paint";
import warm from "../../examples/briefs/golden-hour.json";
import {
  defaults,
  maxModel,
  modelAsset,
  modelId,
  productSchema,
} from "../core/product";
import { applyVariant } from "../core/variant";

const summary = z.object({
  id: z.string().regex(/^p-[0-9a-f]{32}$/),
  title: z.string(),
  revision: z.int().nonnegative(),
});
type Summary = z.infer<typeof summary>;
type Snapshot = { source: Source; images: Map<string, HTMLCanvasElement> };
const initial = {
  source: reference,
  images: new Map<string, HTMLCanvasElement>(),
};
type History = { past: Snapshot[]; current: Snapshot; future: Snapshot[] };

async function request(path: string, method = "GET", body?: unknown) {
  const file = body instanceof File;
  const response = await fetch("/api/projects" + path, {
    method,
    headers: {
      "X-Studio": "editor",
      "Content-Type": file ? body.type : "application/json",
    },
    body: file ? body : JSON.stringify(body),
  }).catch(() => {
    throw Error(
      "Check that Studio is running and retry. Your current campaign is still open.",
    );
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw Error(data?.error ?? "Local project request failed. Please retry.");
  }
  return response;
}
async function image(id: string, asset: FileAsset, revision: number) {
  const res = await request(
    "/" + id + "/assets/" + asset.id + "?revision=" + revision,
  );
  const bitmap = await createImageBitmap(await res.blob());
  const c = sheet(asset.width, asset.height);
  c.drawImage(bitmap, 0, 0);
  bitmap.close();
  return c.canvas;
}
async function snapshot(response: Response) {
  const source = editable(await response.json());
  const images = new Map<string, HTMLCanvasElement>();
  for (const asset of files(source))
    images.set(
      asset.id,
      await image(source.campaign.id, asset, source.campaign.revision),
    );
  return { source, images };
}
export function useEditor() {
  const [saved, saveBase] = useState(initial);
  const [history, setHistory] = useState<History>({
    past: [],
    current: initial,
    future: [],
  });
  const { past, current, future } = history;
  const { source, images } = current;
  const [error, report] = useState("");
  const [busy, wait] = useState(false);
  const [projects, list] = useState<Summary[]>([]);
  const [generation, increment] = useState(0);
  const [fallback, showFallback] = useState(false);
  const loading = useRef(false);
  const readonly = saved === initial;
  const dirty = useMemo(
    () => JSON.stringify(source) !== JSON.stringify(saved.source),
    [source, saved],
  );
  const id = source.campaign.id;
  function replace(item: Snapshot, opening = true) {
    setHistory({ past: [], current: item, future: [] });
    saveBase(item);
    if (opening) {
      showFallback(false);
      increment((g) => g + 1);
    }
    window.history.replaceState(
      null,
      "",
      item === initial ? "/" : "/?project=" + item.source.campaign.id,
    );
  }
  async function run(task: () => Promise<void>) {
    if (loading.current) return false;
    loading.current = true;
    wait(true);
    report("");
    try {
      await task();
      return true;
    } catch (e) {
      report(e instanceof Error ? e.message : "Project action failed. Retry.");
      return false;
    } finally {
      loading.current = false;
      wait(false);
    }
  }
  function open(next: string) {
    if (
      dirty &&
      !confirm("Discard unsaved changes and open the saved campaign?")
    )
      return Promise.resolve(false);
    return run(async () => {
      if (next === "reference") replace(initial);
      else {
        const key = summary.shape.id.parse(next);
        replace(await snapshot(await request("/" + key)));
      }
    });
  }
  useEffect(() => {
    const next = new URLSearchParams(location.search).get("project");
    if (next) void open(next);
  }, []);
  useEffect(() => {
    document.title = source.campaign.title + " — Immersive Studio";
    if (!dirty) return;
    const onLeave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty, source.campaign.title]);
  const refresh = () =>
    run(async () =>
      list(z.array(summary).parse(await (await request("")).json())),
    );
  function create(title: string, brief = warm) {
    if (dirty && !confirm("Discard unsaved changes and create a campaign?"))
      return Promise.resolve(false);
    return run(async () =>
      replace(await snapshot(await request("", "POST", { ...brief, title }))),
    );
  }
  function duplicate(title: string) {
    if (readonly) return create(title);
    return run(async () =>
      replace(
        await snapshot(
          await request("/" + id + "/duplicate", "POST", {
            title,
            expectedRevision: saved.source.campaign.revision,
            ...(dirty ? { source } : {}),
          }),
        ),
      ),
    );
  }
  function save() {
    if (!dirty || busy || readonly) return;
    return run(async () => {
      const res = await request("/" + id, "PUT", {
        expectedRevision: saved.source.campaign.revision,
        source,
      });
      const next = editable(await res.json());
      replace({ source: next, images }, false);
    });
  }
  function edit(
    change: (draft: Source) => void,
    extra?: [string, HTMLCanvasElement],
  ) {
    if (readonly || (loading.current && !extra)) return;
    const next = structuredClone(source);
    change(next);
    if (JSON.stringify(next) === JSON.stringify(source)) return;
    const media = new Map(images);
    for (const [key, value] of saved.images) media.set(key, value);
    if (extra) media.set(...extra);
    for (const key of media.keys())
      if (!files(next).some((a) => a.id === key)) media.delete(key);
    setHistory({
      past: [...past.slice(-29), current],
      current: { source: next, images: media },
      future: [],
    });
  }
  function upload(file: File, usage: FileAsset["usage"]) {
    return run(async () => {
      if (!file.size || file.size > 12 * 1024 * 1024)
        throw Error("Choose an image up to 12 MiB.");
      const query = new URLSearchParams({
        usage,
        credit: "Local import · " + file.name.slice(0, 200),
      });
      const res = await request("/" + id + "/assets?" + query, "POST", file);
      const asset = fileAsset.parse(await res.json());
      const canvas = await image(id, asset, 0);
      edit((doc) => bindImage(doc, usage, asset), [asset.id, canvas]);
    });
  }
  async function stageModel(file: File) {
    if (!file.size || file.size > maxModel)
      throw Error("Choose a GLB up to 10 MiB.");
    const query = new URLSearchParams({
      credit: "Local model · " + file.name.slice(0, 200),
    });
    const response = await request("/" + id + "/models?" + query, "POST", file);
    const { key, sha256 } = z
      .object({ key: modelId, sha256: z.string() })
      .parse(await response.json());
    const { renderStill } = await import("../render/models");
    const original = await file.arrayBuffer();
    const digest = new Uint8Array(
      await crypto.subtle.digest("SHA-256", original),
    );
    if (
      Array.from(digest, (x) => x.toString(16).padStart(2, "0")).join("") !==
      sha256
    )
      throw Error("Model changed during import. Select it again.");
    const still = await renderStill(original);
    const result = await request(
      "/" + id + "/stills?key=" + key,
      "POST",
      still,
    );
    return modelAsset.parse(await result.json());
  }
  function interactive(gold: File, blue: File) {
    return run(async () => {
      const doc = structuredClone(source);
      const models = {
        gold: await stageModel(gold),
        blue: await stageModel(blue),
      };
      bindImage(doc, "subject");
      doc.campaign.version = "1.1.0";
      doc.campaign.product = productSchema.parse({
        version: 1,
        kind: "model3d",
        target: "hero",
        pivot: "base-center",
        selected: "gold",
        models,
        ...defaults,
      });
      const hero = doc.scene.elements.find((el) => el.id === "hero")!;
      if (hero.kind !== "asset") throw Error("Select a fragrance template.");
      hero.anchor = [0.5, 1];
      hero.fit = "contain";
      applyVariant(doc, "gold");
      const res = await request("/" + id + "/duplicate", "POST", {
        expectedRevision: source.campaign.revision,
        title: source.campaign.title.slice(0, 140) + " · 3D",
        source: doc,
      });
      replace(await snapshot(res));
    });
  }
  function replaceModel(slot: "gold" | "blue", file: File) {
    return run(async () => {
      const asset = await stageModel(file);
      const next = structuredClone(source);
      next.campaign.product!.models[slot] = asset;
      editable(next);
      setHistory({
        past: [...past.slice(-29), current],
        current: { source: next, images },
        future: [],
      });
    });
  }
  function undo() {
    if (past.length && !busy)
      setHistory({
        past: past.slice(0, -1),
        current: past.at(-1)!,
        future: [current, ...future],
      });
  }
  function redo() {
    if (future.length && !busy)
      setHistory({
        past: [...past, current],
        current: future[0],
        future: future.slice(1),
      });
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || document.querySelector("dialog[open]"))
        return;
      const k = e.key.toLowerCase();
      if (k === "s") {
        e.preventDefault();
        save();
        return;
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      if (k === "z" || k === "y") {
        e.preventDefault();
        if (k === "y" || e.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return {
    saved: saved.source,
    source,
    images,
    readonly,
    dirty,
    busy,
    generation,
    error,
    report,
    projects,
    refresh,
    open,
    create,
    duplicate,
    save,
    edit,
    upload,
    interactive,
    replaceModel,
    fallback,
    showFallback,
    undo,
    redo,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
  };
}
export type Editor = ReturnType<typeof useEditor>;
