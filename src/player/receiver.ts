import { z } from "zod";
import type { Update } from "../devices/simulator";
import { latest } from "../devices/latest";
import { profiles, total } from "../lighting/mapping";

async function post(
  action: string,
  data: unknown,
  token = "",
  signal?: AbortSignal,
) {
  const response = await fetch("/api/simulation/" + action, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Player": "review",
      "X-Session": token,
    },
    body: JSON.stringify(data),
    signal: AbortSignal.any([
      AbortSignal.timeout(2500),
      ...(signal ? [signal] : []),
    ]),
    keepalive: action === "stop",
  });
  if (!response.ok) throw Error("Simulation unavailable");
  return response;
}

export type Delivery = { rgb: Uint8Array; frame: number; failed: boolean };
export function connect(
  id: string,
  report: (sample: Update, result: Delivery) => void,
  failed: () => void,
) {
  let token = "",
    closed = false,
    heartbeat = 0,
    activeEpoch = 0;
  const ready = post("start", { id }).then(async (response) => {
    token = z.uuid().parse((await response.json()).token);
    if (closed) {
      release();
      return;
    }
    heartbeat = window.setInterval(() => {
      void post("hold", {}, token).catch(() => {
        if (!closed) failed();
      });
    }, 2000);
  });
  function release() {
    if (token) void post("stop", {}, token).catch(() => {});
  }
  const queue = latest<Update, Delivery>(
    async (sample, signal) => {
      const response = await post("frame", sample, token, signal);
      const rgb = new Uint8Array(await response.arrayBuffer());
      const profile = profiles.find((x) => x.id === sample.settings.profile)!;
      if (rgb.length !== total(profile.edgeCounts) * 3)
        throw Error("Invalid receiver size");
      return {
        rgb,
        frame: Number(response.headers.get("X-Light-Frame")),
        failed: response.headers.get("X-Failed") === "true",
      };
    },
    (sample, result) => {
      if (activeEpoch === sample.epoch) report(sample, result);
    },
    failed,
    (sample) =>
      sample.idle ? 0 : sample.settings.transport === "slow" ? 300 : 0,
  );
  let waiting: Update | undefined;
  ready
    .then(() => {
      if (waiting) queue.submit(waiting);
      waiting = undefined;
    })
    .catch(() => {
      if (!closed) failed();
    });
  return {
    submit(sample: Update) {
      activeEpoch = sample.epoch;
      if (token) queue.submit(sample);
      else waiting = sample;
    },
    stop() {
      closed = true;
      queue.stop();
      clearInterval(heartbeat);
      release();
    },
  };
}
