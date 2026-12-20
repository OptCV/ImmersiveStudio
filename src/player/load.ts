import { manifestSchema, packageId, type Manifest } from "../core/manifest";
import { z } from "zod";
import { deviceInfo, type DeviceInfo } from "../lighting/mapping";

export const fileURL = (id: string, name: string) =>
  "/api/packages/" + id + "/files/" + name;
async function get(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  if (!response.ok) throw Error("Local package unavailable.");
  return response;
}
export type Selection = {
  manifest: Manifest;
  track: Uint8Array;
  warning: string;
  device?: DeviceInfo;
};
async function probe(m: Manifest) {
  const video = document.createElement("video");
  video.muted = true;
  video.preload = "auto";
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error("Video timed out")), 12000);
      video.onerror = () => {
        clearTimeout(timeout);
        reject(Error("Cannot decode video"));
      };
      video.onloadeddata = () => {
        // Check a second decode at the far end before committing the pointer.
        video.onseeked = () => {
          clearTimeout(timeout);
          resolve();
        };
        video.currentTime = (m.video.frameCount - 0.5) / m.video.fps;
      };
      video.src = fileURL(m.packageId, "video.mp4");
    });
    const { width, height, frameCount, fps } = m.video;
    if (
      video.videoWidth !== width ||
      video.videoHeight !== height ||
      Math.abs(video.duration - frameCount / fps) > 0.002 ||
      !Number.isFinite(video.duration)
    )
      throw Error("Video does not match manifest");
  } finally {
    video.onerror = video.onloadeddata = video.onseeked = null;
    video.removeAttribute("src");
    video.load();
  }
}
export async function selectPackage(failed: Set<string>): Promise<Selection> {
  const state = z
    .object({
      choices: z.array(packageId).max(3),
      warning: z.string(),
      device: deviceInfo.optional(),
    })
    .parse(await (await get("/api/player")).json());
  let warning = state.warning;
  for (const id of state.choices) {
    if (failed.has(id)) continue;
    try {
      const manifest = manifestSchema.parse(
        await (await get("/api/packages/" + id)).json(),
      );
      if (manifest.packageId !== id) throw Error();
      const track = new Uint8Array(
        await (await get(fileURL(id, "lighting.rgb"))).arrayBuffer(),
      );
      if (track.length !== manifest.files[1].bytes) throw Error();
      await probe(manifest);
      await get("/api/player/activate", {
        method: "POST",
        headers: { "X-Player": "review", "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      return {
        manifest,
        device: state.device,
        track,
        warning: failed.size
          ? "Playback failed. Restored the previous package."
          : warning,
      };
    } catch {
      warning =
        "Cannot play the selected package. Check the files and browser codec support.";
    }
  }
  throw Error(
    warning ||
      "No playable package. Start Player with a verified package directory.",
  );
}
