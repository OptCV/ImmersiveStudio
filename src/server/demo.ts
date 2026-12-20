import { handleShutdown } from "./shutdown";
import { build } from "vite";
import { origin, serveLocal } from "./api";

export async function start() {
  await build();
  const server = serveLocal(true);
  console.log("Immersive Studio · " + origin);
  return () => server.stop(true);
}
if (import.meta.main) handleShutdown(await start());
