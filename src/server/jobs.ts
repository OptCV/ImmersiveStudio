import { Hono } from "hono";
import { dirname, resolve } from "node:path";
import { z } from "zod";
import { ProjectStore, within } from "./store";
import { deliver, modeSchema, outputRoot } from "../build/delivery";
import { flatOptions, checkMP4, type Import } from "../build/flat";
import { videoLimit } from "../build/media";
import { runContext } from "../build/tools";

type Job = {
  id: string;
  phase: string;
  done: number;
  total: number;
  state: "running" | "failed" | "canceled" | "ready";
  warnings: string[];
  error?: string;
  result?: Awaited<ReturnType<typeof deliver>>;
};
export function jobs(store: ProjectStore, origin: string) {
  const api = new Hono();
  const root = outputRoot(dirname(store.root));
  const recent = new Map<string, Job>();
  let current:
    | { id: string; cancel: AbortController; finished: Promise<void> }
    | undefined;
  let uploading = false,
    closed = false;
  function start(
    input: string | Import,
    mode: z.infer<typeof modeSchema>,
    check?: () => void,
  ) {
    if (current || closed)
      throw Error("Studio is busy. Retry after the current export.");
    const id = crypto.randomUUID();
    const job: Job = {
      id,
      phase: "Preparing",
      done: 0,
      total: 1,
      state: "running",
      warnings: [],
    };
    if (recent.size >= 20) recent.delete(recent.keys().next().value!);
    recent.set(id, job);
    const cancel = new AbortController();
    const run = runContext(cancel.signal, (phase, done, total) =>
      Object.assign(job, { phase, done, total }),
    );
    const finished = deliver(run, input, mode, root, check)
      .then((result) => {
        job.result = result;
        job.state = "ready";
      })
      .catch((error) => {
        job.state = cancel.signal.aborted ? "canceled" : "failed";
        job.error = cancel.signal.aborted
          ? "Export canceled"
          : error instanceof Error
            ? error.message
            : "Export failed. Check tools and disk space.";
      })
      .finally(() => {
        job.warnings = [...run.warnings];
        current = undefined;
      });
    current = { id, cancel, finished };
    return { id };
  }
  api.onError((error, c) =>
    c.json(
      {
        error:
          error instanceof z.ZodError
            ? "Invalid export option " + error.issues[0].path.join(".")
            : error.message,
      },
      400,
    ),
  );
  api.use("/jobs/*", async (c, next) => {
    if (
      c.req.header("X-Studio") !== "editor" ||
      (c.req.method !== "GET" && c.req.header("Origin") !== origin)
    )
      return c.json({ error: "Use local Studio." }, 403);
    c.header("Cache-Control", "no-store");
    c.header("X-Content-Type-Options", "nosniff");
    await next();
  });
  api.post("/projects/:id/builds", async (c) => {
    if (
      c.req.header("Content-Type") !== "application/json" ||
      !(Number(c.req.header("Content-Length")) <= 4096)
    )
      return c.json({ error: "Expected a small JSON request." }, 400);
    const { revision, mode } = z
      .strictObject({ revision: z.int().positive(), mode: modeSchema })
      .parse(await c.req.json());
    const id = c.req.param("id"),
      reference = id === "reference";
    const dir = reference ? resolve("examples/aurel") : store.revisionPath(id);
    function check() {
      if (
        (reference ? 1 : store.get(id).campaign.revision) !== revision ||
        (!reference && store.revisionPath(id) !== dir)
      )
        throw Error(
          "Revision changed. Reopen the saved campaign before exporting.",
        );
    }
    check();
    return c.json(start(dir, mode, check), 202);
  });
  api.post("/jobs/flattened", async (c) => {
    if (current || uploading)
      return c.json({ error: "Please wait for the current job." }, 409);
    if (
      c.req.header("Content-Type") !== "video/mp4" ||
      !(Number(c.req.header("Content-Length")) <= videoLimit)
    )
      return c.json({ error: "Select an MP4 up to 128 MiB." }, 413);
    const { mode, ...options } = flatOptions
      .extend({ mode: modeSchema, intensity: z.coerce.number().min(0).max(1) })
      .parse(c.req.query());
    uploading = true;
    try {
      const bytes = new Uint8Array(await c.req.arrayBuffer());
      checkMP4(bytes);
      return c.json(start({ options, bytes }, mode), 202);
    } finally {
      uploading = false;
    }
  });
  api.get("/jobs/:id", (c) => {
    const job = recent.get(c.req.param("id"));
    return job
      ? c.json(job)
      : c.json({ error: "Job expired. Check the exports folder." }, 404);
  });
  api.post("/jobs/:id/cancel", (c) => {
    if (current?.id === c.req.param("id")) current.cancel.abort();
    return c.json({ ok: true });
  });
  api.get("/jobs/:id/:file", (c) => {
    const result = recent.get(c.req.param("id"))?.result;
    const file = c.req.param("file");
    if (!result || (file !== "video.mp4" && file !== "approval.png"))
      return c.notFound();
    const path = within(
      root,
      result.id,
      file === "video.mp4" ? "package" : "proofs",
      file,
    );
    return new Response(Bun.file(path), {
      headers: { "Cache-Control": "no-store" },
    });
  });
  return {
    api,
    async close() {
      closed = true;
      current?.cancel.abort();
      await current?.finished;
    },
  };
}
