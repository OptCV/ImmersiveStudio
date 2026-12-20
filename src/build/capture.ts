import { z } from "zod";
import type { CaptureJob } from "./edge";
import { readFileSync } from "node:fs";
import { files, type Source } from "../core/source";
import { read } from "../server/store";
import type { Run } from "./tools";
import type {} from "./canvas";
import { readModel, inspectGLB } from "../server/glb";
export const renderer = "159.0.4402.72";
export async function script(name: string) {
  const result = await Bun.build({
    target: "browser",
    format: "iife",
    entrypoints: ["src/build/" + name + ".ts"],
  });
  if (!result.success)
    throw Error("Could not bundle local renderer. " + result.logs.join(" "));
  return result.outputs[0].text();
}
const frame = z.object({
  png: z.string().min(1),
  warnings: z.array(z.string()),
});

export async function inBrowser(
  run: Run,
  job: CaptureJob,
  total: number,
  send: (png: Buffer) => Promise<void>,
) {
  run.signal.throwIfAborted();
  const node = Bun.which("node");
  if (!node) throw Error("Install Node 24 on PATH for Edge capture.");
  let count = 0;
  let failure: unknown;
  const child = Bun.spawn([node, "src/build/edge.ts"], {
    windowsHide: true,
    serialization: "json",
    ipc(message) {
      void receive(message).catch((error) => {
        failure = error;
        stop();
      });
    },
  });
  const timer = setTimeout(() => {
    failure = Error(
      "Edge capture timed out. Check Node 24 and restart Studio.",
    );
    child.kill();
  }, 45_000);
  let disconnected = false;
  const stop = () => {
    if (!disconnected && child.exitCode === null) {
      disconnected = true;
      child.disconnect();
    }
  };
  async function receive(message: unknown) {
    run.signal.throwIfAborted();
    const error = z.object({ error: z.string() }).safeParse(message);
    if (error.success) throw Error(error.data.error);
    const { png, warnings } = frame.parse(message);
    for (const warning of warnings) run.warnings.add(warning);
    await send(Buffer.from(png, "base64"));
    count++;
    if ("scene" in job) {
      run.report("Rendering", count, total);
      if (!run.signal.aborted) child.send(count === total ? "done" : "next");
    }
    timer.refresh();
  }
  run.signal.addEventListener("abort", stop, { once: true });
  try {
    child.send(job);
    const code = await child.exited;
    run.signal.throwIfAborted();
    if (failure) throw failure;
    if (code || count !== total)
      throw Error(
        "Incomplete Edge capture. Check Node 24 and Edge " + renderer,
      );
  } finally {
    clearTimeout(timer);
    run.signal.removeEventListener("abort", stop);
    stop();
    if (child.exitCode === null) child.kill();
    await child.exited;
  }
}
export async function prepare(dir: string, doc: Source) {
  const fonts = [400, 500].map((weight) =>
    readFileSync(
      "node_modules/@fontsource/newsreader/files/newsreader-latin-" +
        weight +
        "-normal.woff2",
      "base64",
    ),
  );
  const images = files(doc).map(({ id, path }): [string, string] => [
    id,
    read(dir, path, 18 * 1024 * 1024).toString("base64"),
  ]);
  const models: [string, string][] = [];
  const p = doc.campaign.product;
  if (p) {
    const asset = p.models[p.selected];
    const bytes = readModel(dir, asset);
    await inspectGLB(bytes);
    models.push([asset.id, bytes.toString("base64")]);
  }
  return { doc, fonts, images, models, code: await script("canvas") };
}
export async function capture(
  run: Run,
  input: Awaited<ReturnType<typeof prepare>>,
  send: (png: Buffer) => Promise<void>,
  singleFrame?: number,
) {
  const { code, ...scene } = input;
  await inBrowser(
    run,
    { renderer, code, scene, first: singleFrame ?? 0 },
    singleFrame === undefined ? scene.doc.campaign.frameCount : 1,
    send,
  );
}
