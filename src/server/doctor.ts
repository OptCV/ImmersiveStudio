import { health, origin } from "./api";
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
for (const name of ["ffmpeg", "ffprobe"]) {
  const tool = Bun.which(name);
  console.log(
    tool
      ? Bun.spawnSync([tool, "-version"]).stdout.toString().split("\n")[0]
      : name + " optional · install on PATH for M3",
  );
}
