import { z } from "zod";
import { atSeconds } from "../core/time";
import type { Manifest } from "../core/manifest";
import {
  profiles,
  mapLEDs,
  settings,
  calibration,
  total,
  type DeviceInfo,
} from "../lighting/mapping";
import { sampleRGB } from "../lighting/track";

export const update = z.strictObject({
  epoch: z.int().nonnegative(),
  sequence: z.int().positive(),
  seconds: z.number().nonnegative(),
  idle: z.boolean(),
  settings,
});
export type Update = z.infer<typeof update>;

export class Simulator {
  private epoch = -1;
  private sequence = -1;
  private current: Uint8Array = new Uint8Array(0);
  private deadline = 0;
  constructor(
    private manifest: Pick<Manifest, "video" | "lighting">,
    private track: Uint8Array,
    private device?: DeviceInfo["profile"],
  ) {
    if (
      track.length !==
      manifest.video.frameCount * total(manifest.lighting.layout) * 3
    )
      throw Error("Incomplete track");
  }
  receive(message: Update, now: number) {
    const { epoch, sequence, seconds, settings: s, idle } = message;
    if (
      epoch < this.epoch ||
      (epoch === this.epoch && sequence <= this.sequence)
    )
      return;
    const { video, lighting } = this.manifest;
    if (seconds > video.frameCount / video.fps)
      throw Error("Time exceeds media duration");
    const profile = this.device ?? profiles.find((p) => p.id === s.profile);
    if (
      !profile ||
      (this.device && (s.profile !== "device" || s.transport !== "normal"))
    )
      throw Error("Invalid output settings");
    const frame = atSeconds(seconds, video, s.offsetMs);
    const input =
      s.pattern === "track"
        ? sampleRGB(this.track, frame, video.frameCount)
        : calibration(s.pattern, lighting.layout, frame, video.frameCount);
    this.epoch = epoch;
    this.sequence = sequence;
    this.deadline = now + 1500;
    this.current =
      idle || s.transport === "failed"
        ? new Uint8Array(total(profile.edgeCounts) * 3)
        : mapLEDs(input, lighting.layout, profile, s.brightness);
    return { frame, bytes: this.current, failed: s.transport === "failed" };
  }
  output(now: number) {
    if (now >= this.deadline) this.current.fill(0);
    return this.current;
  }
  stop() {
    this.current.fill(0);
    this.epoch = Infinity;
  }
}
