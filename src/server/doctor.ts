import { health, origin } from "./api";
import { locate, preflight } from "../build/tools";
import { renderer } from "../build/capture";
import { dependencies, devDependencies } from "../../package.json";
console.log("Studio", health().version, origin, "· Simulation only");
console.log(
  "Bun",
  Bun.version,
  "· Vite",
  devDependencies.vite,
  "· Hono",
  dependencies.hono,
  "· React",
  dependencies.react,
);
const node = Bun.which("node");
console.log(
  "Capture requires Edge",
  renderer,
  "and Node 24 ·",
  node
    ? Bun.spawnSync([node, "--version"]).stdout.toString().trim()
    : "node missing on PATH",
);
for (const name of ["ffmpeg", "ffprobe"] as const) {
  const tool = locate(name);
  console.log(
    tool
      ? Bun.spawnSync([tool, "-version"]).stdout.toString().split("\n")[0]
      : name +
          " missing for export · set " +
          name.toUpperCase() +
          "_PATH or install on PATH",
  );
}
if (locate("ffmpeg") && locate("ffprobe")) {
  try {
    preflight();
    console.log("Media tools ready");
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Check local media tools");
    process.exitCode = 1;
  }
}
