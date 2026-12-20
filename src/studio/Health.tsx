import { useEffect, useState } from "react";
import { z } from "zod";
const response = z.object({
  service: z.literal("Immersive Studio"),
  version: z.string(),
  capabilities: z.object({
    simulation: z.literal(true),
    physicalOutput: z.literal(false),
  }),
});
export function Health() {
  const [status, set] = useState<string | null>("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/health", {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(4000)]),
    })
      .then(async (res) => {
        if (!res.ok) throw Error();
        const { version } = response.parse(await res.json());
        if (!controller.signal.aborted) set(version);
      })
      .catch(() => {
        if (!controller.signal.aborted) set(null);
      });
    return () => controller.abort();
  }, [attempt]);
  return (
    <span className="health" role="status">
      {status === null ? (
        <button
          onClick={() => {
            set("");
            retry(attempt + 1);
          }}
        >
          Service offline · Retry
        </button>
      ) : status ? (
        <span
          title={"Local service v" + status + " · Physical output disabled"}
        >
          Local online
        </span>
      ) : (
        "Connecting…"
      )}
    </span>
  );
}
