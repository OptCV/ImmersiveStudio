import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { edges, lightingSchema } from "../core/schema";
import type { Editor } from "./useEditor";
import { Icon } from "./Icon";
import "./delivery.css";

const jobId = z.uuid();
const report = z.object({
  state: z.enum(["running", "failed", "canceled", "ready"]),
  done: z.int(),
  total: z.int(),
  phase: z.string(),
  error: z.string().optional(),
  warnings: z.array(z.string()),
  result: z
    .object({
      dir: z.string(),
      frameCount: z.int(),
      revision: z.int(),
      mode: lightingSchema.shape.mode,
      kind: z.enum(["layered", "flattened"]),
    })
    .optional(),
});
async function api(url: string, body?: File | string, signal?: AbortSignal) {
  const res = await fetch("/api/" + url, {
    method: body === undefined ? "GET" : "POST",
    body,
    signal,
    headers: {
      "X-Studio": "editor",
      "Content-Type": body instanceof File ? "video/mp4" : "application/json",
    },
  });
  if (!res.ok)
    throw Error(
      (await res.json().catch(() => null))?.error ??
        "Could not read the local export.",
    );
  return res;
}
function message(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Check the local service and retry.";
}
export function Delivery({ editor: e }: { editor: Editor }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [flat, change] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [id, select] = useState(""),
    [status, update] = useState<z.infer<typeof report>>(),
    [review, show] = useState<string[]>([]);
  const { campaign, lighting } = e.saved;
  useEffect(() => {
    if (!id) return;
    const abort = new AbortController(),
      urls: string[] = [];
    const { signal } = abort;
    let timer: number;
    const url = "jobs/" + id;
    async function poll() {
      try {
        const state = report.parse(
          await (await api(url, undefined, signal)).json(),
        );
        if (signal.aborted) return;
        update(state);
        if (state.state === "running") {
          timer = window.setTimeout(poll, 350);
          return;
        }
        if (state.result) {
          for (const name of ["video.mp4", "approval.png"]) {
            const blob = await (
              await api(url + "/" + name, undefined, signal)
            ).blob();
            if (signal.aborted) return;
            urls.push(URL.createObjectURL(blob));
          }
          show(urls);
        }
        wait(false);
      } catch (error) {
        if (!signal.aborted) {
          fail(message(error));
          wait(false);
        }
      }
    }
    void poll();
    return () => {
      abort.abort();
      window.clearTimeout(timer);
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [id]);
  async function submit(form: HTMLFormElement) {
    fail("");
    wait(true);
    select("");
    update(undefined);
    show([]);
    try {
      const data = new FormData(form);
      const mode = String(data.get("mode"));
      let res: Response;
      if (flat) {
        const file = data.get("clip");
        if (
          !(file instanceof File) ||
          !file.size ||
          file.size > 128 * 1024 * 1024
        )
          throw Error("Choose an MP4 up to 128 MiB.");
        const query = new URLSearchParams();
        data.forEach((v, k) => {
          if (typeof v === "string") query.set(k, v);
        });
        query.set("credit", "Local import · " + file.name.slice(0, 200));
        res = await api("jobs/flattened?" + query, file);
      } else {
        res = await api(
          "projects/" + (e.readonly ? "reference" : campaign.id) + "/builds",
          JSON.stringify({ revision: campaign.revision, mode }),
        );
      }
      select(jobId.parse((await res.json()).id));
    } catch (err) {
      fail(message(err));
      wait(false);
    }
  }
  const result = status?.result;
  return (
    <>
      <button
        className="projects export"
        disabled={e.busy}
        onClick={() => modal.current?.showModal()}
      >
        Export
      </button>
      <dialog
        ref={modal}
        className="library delivery"
        aria-label="Export campaign"
        onCancel={(ev) => {
          if (busy) ev.preventDefault();
        }}
        onClose={() => {
          if (modal.current) modal.current.querySelector("video")?.pause();
        }}
      >
        <h2>
          Export campaign
          <button
            aria-label="Close export"
            disabled={busy}
            onClick={() => modal.current?.close()}
          >
            <Icon name="close" />
          </button>
        </h2>
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            void submit(ev.currentTarget);
          }}
        >
          <fieldset disabled={busy}>
            <div className="segment">
              <button
                type="button"
                aria-pressed={!flat}
                onClick={() => change(false)}
              >
                Saved campaign
              </button>
              <button
                type="button"
                aria-pressed={flat}
                onClick={() => change(true)}
              >
                Flattened MP4
              </button>
            </div>
            {flat ? (
              <>
                <p>
                  A finished video has no separate artwork layers. Select or
                  replace a local H.264 clip up to 60 seconds. The original
                  stays with the new source.
                </p>
                <label>
                  Video
                  <input name="clip" type="file" accept="video/mp4" required />
                </label>
                <label>
                  Campaign title
                  <input
                    name="title"
                    required
                    maxLength={160}
                    defaultValue="Imported film"
                  />
                </label>
                <div className="fields">
                  <label>
                    Display
                    <select name="orientation">
                      <option value="portrait">Portrait</option>
                      <option value="landscape">Landscape</option>
                    </select>
                  </label>
                  <label>
                    Framing
                    <select name="fit">
                      <option value="contain">Contain</option>
                      <option value="crop">Center crop</option>
                    </select>
                  </label>
                </div>
                <div className="fields fade">
                  <label>
                    Fade color
                    <input name="color" type="color" defaultValue="#ffc276" />
                  </label>
                  <label>
                    Peak (0–1)
                    <input
                      type="number"
                      min={0}
                      max={1}
                      step={0.01}
                      name="intensity"
                      defaultValue={0.45}
                      required
                    />
                  </label>
                  <label>
                    Edge
                    <select name="edge">
                      {["all", ...edges].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <small>
                  The fade peaks halfway through the clip. Ambient ignores cues.
                </small>
              </>
            ) : (
              <p>
                {campaign.title} · Rev {campaign.revision}
                <br />
                {e.dirty
                  ? "Save your edits before exporting."
                  : "Uses saved artwork and timing. Preview overrides are excluded."}
              </p>
            )}
            <label>
              Final lighting
              <select name="mode" defaultValue={lighting.mode}>
                <option value="hybrid">Hybrid · sampled edges and cues</option>
                <option value="ambient">Ambient · sampled edges</option>
                <option value="cinematic">Cinematic · authored cues</option>
              </select>
            </label>
            <button className="primary" disabled={!flat && e.dirty}>
              Build package
            </button>
          </fieldset>
          {busy && (
            <div className="progress" role="status">
              {status?.phase ?? "Preparing"}{" "}
              {status && status.done + " / " + status.total}
              <progress value={status?.done ?? 0} max={status?.total ?? 1} />
              <button
                type="button"
                disabled={!id}
                onClick={() =>
                  void api("jobs/" + id + "/cancel", "{}").catch((err) =>
                    fail(message(err)),
                  )
                }
              >
                Cancel export
              </button>
            </div>
          )}
          {(error || status?.error) && (
            <p role="alert">{error || status?.error}</p>
          )}
          {status?.warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
          {result && (
            <section>
              <h3>Verified package · {result.kind}</h3>
              <p>
                Rev {result.revision} · {result.mode} · {result.frameCount}{" "}
                frames
              </p>
              <code>{result.dir}</code>
              {review.length === 2 && (
                <>
                  <p>Clean video</p>
                  <video controls muted loop src={review[0]} />
                  <a href={review[1]} target="_blank" rel="noreferrer">
                    Open approval sheet with simulated wall
                    <img alt="Wall proof" src={review[1]} />
                  </a>
                </>
              )}
            </section>
          )}
        </form>
      </dialog>
    </>
  );
}
