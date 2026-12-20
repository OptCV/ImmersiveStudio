import { z } from "zod";
import type { Run, Tools } from "./tools";
import { campaignSchema } from "../core/schema";
export { videoLimit } from "../server/payload";
export const fitSchema = z.enum(["crop", "contain"]);
export type Fit = z.infer<typeof fitSchema>;
export const geometry = campaignSchema.shape.canvas.pick({
  width: true,
  height: true,
});
export type Size = z.infer<typeof geometry>;
export type Area = Size & { x: number; y: number };
export type Timing = Size & { fps: number; frameCount: number };
const inputFlags = [
  "-protocol_whitelist",
  "file",
  "-format_whitelist",
  "mov",
  "-enable_drefs",
  "0",
  "-f",
  "mov",
];
// FFmpeg 9.1 can drop stream-level primaries and transfer tags on PNG input.
// Attach them to the filtered frames before handing them to libx264.
const outputColor =
  "setparams=range=limited:colorspace=bt709:color_primaries=bt709:color_trc=bt709";
export const encoding = [
  "-an",
  "-sn",
  "-dn",
  "-map_metadata",
  "-1",
  "-map_chapters",
  "-1",
  "-c:v",
  "libx264",
  "-threads",
  "4",
  "-preset",
  "veryfast",
  "-crf",
  "17",
  "-pix_fmt",
  "yuv420p",
  "-colorspace",
  "bt709",
  "-color_primaries",
  "bt709",
  "-color_trc",
  "bt709",
  "-color_range",
  "tv",
  "-movflags",
  "+faststart",
];
type Writer = (sink: Bun.FileSink) => Promise<void>;
type Reader = (stream: ReadableStream<Uint8Array>) => Promise<void>;
async function collect(stream: ReadableStream<Uint8Array>, limit: number) {
  let total = 0;
  const chunks = [];
  for await (const chunk of stream) {
    total += chunk.length;
    if (total > limit)
      throw Error("Media report exceeds the inspection limit.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString();
}
// Drain both pipes concurrently. A failed/canceled producer must also reap its child.
export async function command(
  run: Run,
  args: string[],
  write?: Writer,
  read?: Reader,
) {
  run.signal.throwIfAborted();
  const child = Bun.spawn(args, {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
    windowsHide: true,
  });
  const stop = () => {
    if (child.exitCode === null) child.kill();
  };
  const timeout = setTimeout(stop, 10 * 60 * 1000);
  run.signal.addEventListener("abort", stop, { once: true });
  async function feed() {
    try {
      await write?.(child.stdin);
    } finally {
      await child.stdin.end();
    }
  }
  try {
    const [code, err, out] = await Promise.all([
      child.exited,
      collect(child.stderr, 65536),
      read ? read(child.stdout) : collect(child.stdout, 8 * 1024 * 1024),
      feed(),
    ]);
    run.signal.throwIfAborted();
    if (code !== 0 || err.trim())
      throw Error(
        "Media processing failed. Check the MP4 and disk space. " +
          err.slice(-400),
      );
    return out || "";
  } finally {
    clearTimeout(timeout);
    run.signal.removeEventListener("abort", stop);
    stop();
    await child.exited;
  }
}
const streamSchema = z.object({
  codec_type: z.string(),
  codec_name: z.string(),
  width: z.int().optional(),
  height: z.int().optional(),
  sample_aspect_ratio: z.string().optional(),
  duration: z.string().optional(),
  side_data_list: z
    .array(z.object({ rotation: z.number().optional() }))
    .optional(),
  pix_fmt: z.string().optional(),
  avg_frame_rate: z.string().optional(),
  time_base: z.string().optional(),
  start_pts: z.int().optional(),
  color_space: z.string().optional(),
  color_transfer: z.string().optional(),
  color_primaries: z.string().optional(),
  color_range: z.string().optional(),
});
const streams = z.array(streamSchema).min(1).max(8);
async function probe(run: Run, t: Tools, path: string, frames: boolean) {
  const raw = await command(run, [
    t.ffprobe,
    "-v",
    "error",
    ...inputFlags,
    "-show_streams",
    ...(frames
      ? ["-show_frames", "-show_entries", "stream:frame=pts,duration"]
      : []),
    "-of",
    "json",
    path,
  ]);
  return parseStreams(JSON.parse(raw));
}
function parseStreams(data: { streams: unknown; frames?: unknown }) {
  const list = streams.parse(data.streams);
  const v = list.find((s) => s.codec_type === "video");
  if (
    !v ||
    v.codec_name !== "h264" ||
    list.filter((s) => s.codec_type === "video").length !== 1 ||
    v.side_data_list?.some((s) => s.rotation) ||
    !v.width ||
    !v.height ||
    v.width > 4096 ||
    v.height > 4096 ||
    v.width * v.height > 8500000 ||
    (v.sample_aspect_ratio && v.sample_aspect_ratio !== "1:1")
  )
    throw Error(
      "Choose one square-pixel H.264 video with upright orientation and up to 8.5 MP.",
    );
  return { v, width: v.width, height: v.height, list, frames: data.frames };
}
type Target = Size & { fps: number; frameCount?: number };
export async function verifyVideo(
  run: Run,
  t: Tools,
  path: string,
  target: Target,
) {
  return checkTiming(await probe(run, t, path, true), target);
}
export function checkTiming(
  { v, width, height, list, frames }: ReturnType<typeof parseStreams>,
  target: Target,
) {
  const timestamps = z
    .array(z.object({ pts: z.int(), duration: z.int().optional() }))
    .min(1)
    .max(36000)
    .parse(frames);
  const { fps } = target;
  const [num, den] = (v.time_base ?? "").split("/").map(Number);
  const step = den / (num * fps);
  if (
    v.color_space !== "bt709" ||
    v.color_primaries !== "bt709" ||
    v.color_transfer !== "bt709" ||
    v.color_range !== "tv"
  )
    throw Error(
      "Expected limited-range BT.709 matrix, primaries and transfer tags. Check the FFmpeg build.",
    );
  if (
    list.length !== 1 ||
    v.pix_fmt !== "yuv420p" ||
    width !== target.width ||
    height !== target.height ||
    v.start_pts !== 0 ||
    v.avg_frame_rate !== fps + "/1" ||
    !Number.isSafeInteger(step) ||
    step <= 0 ||
    timestamps.some(
      ({ pts, duration }, i) =>
        pts !== i * step || (duration !== undefined && duration !== step),
    ) ||
    (target.frameCount !== undefined && target.frameCount !== timestamps.length)
  )
    throw Error(
      "Video failed silent CFR, pixel format, size, frame count or timestamp checks.",
    );
  return {
    width,
    height,
    fps,
    frameCount: timestamps.length,
    timeBase: v.time_base,
  };
}
export function areaOf(input: Size, target: Size, fit: Fit): Area {
  const { width: w, height: h } = target;
  const ratio = (fit === "contain" ? Math.min : Math.max)(
    w / input.width,
    h / input.height,
  );
  const round = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  const width = round(input.width * ratio),
    height = round(input.height * ratio);
  if (width > 8192 || height > 8192)
    throw Error("Crop would require excessive scaling. Choose contain.");
  return {
    width,
    height,
    x: 2 * Math.floor((w - width) / 4),
    y: 2 * Math.floor((h - height) / 4),
  };
}
export async function checkInput(run: Run, t: Tools, path: string) {
  const info = await probe(run, t, path, false);
  const seconds = Number(info.v.duration);
  if (!(seconds > 0 && seconds <= 60))
    throw Error("Use a clip up to 60 seconds with a declared duration.");
  return info;
}
export async function normalizeVideo(
  run: Run,
  t: Tools,
  path: string,
  output: string,
  target: Size & { fps: number },
  fit: Fit,
) {
  const info = await checkInput(run, t, path);
  const rect = areaOf(info, target, fit);
  const { width, height, x, y } = rect;
  const frame = target.width + ":" + target.height;
  const filter = [
    "setpts=PTS-STARTPTS",
    "fps=" + target.fps,
    "scale=" + width + ":" + height + ":out_color_matrix=bt709:out_range=tv",
    "format=yuv420p",
    fit === "contain"
      ? "pad=" + frame + ":" + x + ":" + y
      : "crop=" + frame + ":" + -x + ":" + -y,
    "setsar=1",
    outputColor,
  ];
  run.report("Normalizing", 0, 1);
  await command(run, [
    t.ffmpeg,
    "-v",
    "error",
    "-xerror",
    ...inputFlags,
    "-i",
    path,
    "-map",
    "0:v:0",
    "-vf",
    filter.join(","),
    "-frames:v",
    String(target.fps * 60 + 1),
    ...encoding,
    "-n",
    output,
  ]);
  const timing = await verifyVideo(run, t, output, target);
  if (timing.frameCount > target.fps * 60)
    throw Error("Clip exceeds 60 seconds.");
  run.report("Normalizing", 1, 1);
  return {
    timing,
    area:
      fit === "contain"
        ? rect
        : { width: target.width, height: target.height, x: 0, y: 0 },
  };
}
export async function encode(
  run: Run,
  t: Tools,
  video: string,
  target: Timing,
  write: Writer,
) {
  await command(
    run,
    [
      t.ffmpeg,
      "-v",
      "error",
      "-xerror",
      "-f",
      "image2pipe",
      "-framerate",
      String(target.fps),
      "-c:v",
      "png",
      "-i",
      "pipe:0",
      "-vf",
      "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1," +
        outputColor,
      ...encoding,
      "-n",
      video,
    ],
    write,
  );
  return verifyVideo(run, t, video, target);
}
export async function decode(
  run: Run,
  t: Tools,
  path: string,
  timing: Timing,
  visit: (frame: number, rgb: Uint8Array) => void,
) {
  const frame = Buffer.alloc(timing.width * timing.height * 3);
  let n = 0,
    offset = 0;
  await command(
    run,
    [
      t.ffmpeg,
      "-v",
      "error",
      "-xerror",
      ...inputFlags,
      "-i",
      path,
      "-map",
      "0:v:0",
      "-fps_mode",
      "passthrough",
      "-pix_fmt",
      "rgb24",
      "-f",
      "rawvideo",
      "pipe:1",
    ],
    undefined,
    async (stream) => {
      for await (const chunk of stream) {
        run.signal.throwIfAborted();
        for (let i = 0; i < chunk.length;) {
          const count = Math.min(chunk.length - i, frame.length - offset);
          frame.set(chunk.subarray(i, i + count), offset);
          offset += count;
          i += count;
          if (offset === frame.length) {
            visit(n++, frame);
            offset = 0;
            run.report("Decoding", n, timing.frameCount);
          }
        }
      }
    },
  );
  if (offset || n !== timing.frameCount) throw Error("Incomplete video decode");
}
