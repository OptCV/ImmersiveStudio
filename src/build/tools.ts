import { resolve } from "node:path";
import { readdirSync } from "node:fs";
type Tool = "ffmpeg" | "ffprobe";
// A running Studio terminal can predate the WinGet PATH update.
function winget(name: Tool) {
  if (process.platform !== "win32" || !process.env.LOCALAPPDATA) return null;
  const dir = resolve(
    process.env.LOCALAPPDATA,
    "Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe",
  );
  try {
    const versions = readdirSync(dir).filter((entry) =>
      /^ffmpeg-[0-9.]+-full_build$/.test(entry),
    );
    if (versions.length === 1)
      return Bun.which(resolve(dir, versions[0], "bin", name + ".exe"));
  } catch {
    /* Unavailable installations are optional for preview. */
  }
  return null;
}
export function locate(name: Tool) {
  const override = process.env[name.toUpperCase() + "_PATH"];
  if (override) return Bun.which(override);
  const local = resolve(
    "workspace/tools",
    name + (process.platform === "win32" ? ".exe" : ""),
  );
  return Bun.which(name) ?? winget(name) ?? Bun.which(local);
}
export function preflight(find = locate) {
  const get = (name: Tool) => {
    const path = find(name);
    if (!path)
      throw Error(
        "Install " +
          name +
          " on PATH or set " +
          name.toUpperCase() +
          "_PATH to its executable, then restart Studio.",
      );
    return path;
  };
  const ffmpeg = get("ffmpeg"),
    ffprobe = get("ffprobe");
  const versions = [ffmpeg, ffprobe].map((path) => {
    const p = Bun.spawnSync([path, "-version"], { timeout: 5000 });
    if (!p.success) throw Error("Cannot run " + path + " -version");
    return p.stdout.toString().split(/\r?\n/)[0];
  });
  if (
    !Bun.spawnSync([ffmpeg, "-hide_banner", "-encoders"], { timeout: 5000 })
      .stdout.toString()
      .includes(" libx264 ")
  )
    throw Error("Use FFmpeg with the libx264 encoder.");
  return { ffmpeg, ffprobe, versions };
}
export type Tools = ReturnType<typeof preflight>;
export type Run = {
  signal: AbortSignal;
  report: (phase: string, done: number, total: number) => void;
  warnings: Set<string>;
};
export function runContext(
  signal = new AbortController().signal,
  report: Run["report"] = () => {},
): Run {
  return { signal, report, warnings: new Set() };
}
