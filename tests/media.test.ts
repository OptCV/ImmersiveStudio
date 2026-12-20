import { expect, test } from "bun:test";
import { preflight, runContext } from "../src/build/tools";
import { command, checkTiming } from "../src/build/media";
test("timestamps must start at zero, step exactly and match a silent BT.709 stream", () => {
  const v = {
    codec_type: "video",
    codec_name: "h264",
    pix_fmt: "yuv420p",
    start_pts: 0,
    color_space: "bt709",
    color_primaries: "bt709",
    color_transfer: "bt709",
    color_range: "tv",
    time_base: "1/15360",
    avg_frame_rate: "30/1",
  };
  const target = { width: 180, height: 320, fps: 30, frameCount: 3 };
  const info = {
    ...target,
    v,
    list: [v],
    frames: [0, 512, 1024].map((pts) => ({ pts, duration: 512 })),
  };
  expect(checkTiming(info, target).frameCount).toBe(3);
  for (const change of [
    { width: 190 },
    { list: [v, { ...v, codec_type: "audio" }] },
    { v: { ...v, color_range: "pc" } },
    { v: { ...v, color_transfer: undefined } },
    { v: { ...v, color_primaries: undefined } },
    { v: { ...v, start_pts: 1 } },
    { frames: [0, 512, 1023].map((pts) => ({ pts })) },
    { frames: info.frames.slice(1) },
  ])
    expect(() => checkTiming({ ...info, ...change }, target)).toThrow();
});
test("stream full-size binary frames through a real child, cancel while busy and reap", async () => {
  const data = Buffer.alloc(1080 * 1920 * 3, 137);
  let count = 0;
  await command(
    runContext(),
    [process.execPath, "-e", "process.stdin.pipe(process.stdout)"],
    async (sink) => {
      for (let i = 0; i < 3; i++) {
        sink.write(data);
        await sink.flush();
      }
    },
    async (stream) => {
      for await (const chunk of stream) {
        expect(chunk[0]).toBe(137);
        count += chunk.length;
      }
    },
  );
  expect(count).toBe(data.length * 3);
  const controller = new AbortController();
  await expect(
    command(
      runContext(controller.signal),
      [process.execPath, "-e", "console.log(1);setInterval(()=>{},1000)"],
      undefined,
      async (stream) => {
        for await (const _ of stream) controller.abort();
      },
    ),
  ).rejects.toThrow();
  expect(controller.signal.aborted).toBe(true);
}, 15000);
test("missing encoder or probe only blocks delivery and names a remedy", () => {
  for (const tool of ["ffmpeg", "ffprobe"])
    expect(() =>
      preflight((name) => (name === tool ? null : "unused")),
    ).toThrow(tool.toUpperCase() + "_PATH");
});
