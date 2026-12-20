import { resolve } from "node:path";
import { preflight, runContext } from "./tools";
import { inspect } from "./package";
import { modeSchema, deliver } from "./delivery";
const stop = new AbortController();
const cancel = () => stop.abort();
process.once("SIGINT", cancel);
process.once("SIGTERM", cancel);
try {
  const [command, path, option, value, ...rest] = process.argv.slice(2);
  if (
    !path ||
    rest.length ||
    (option && (option !== "--lighting" || !value || command !== "build"))
  )
    throw Error(
      "Supply a directory and optionally --lighting hybrid, cinematic or ambient when building.",
    );
  const run = runContext(stop.signal, (phase, n, total) => {
    if (n === 1 || n === total || n % 30 === 0)
      console.log(phase, n + "/" + total);
  });
  if (command === "inspect") {
    const tools = preflight();
    console.log(tools.versions);
    console.log(
      JSON.stringify(await inspect(run, tools, resolve(path)), null, 2),
    );
  } else if (command === "build") {
    const result = await deliver(
      run,
      path,
      value ? modeSchema.parse(value) : undefined,
    );
    console.log(result.versions);
    for (const warning of run.warnings) console.warn(warning);
    console.log(
      "Verified",
      result.kind,
      result.mode,
      result.frameCount,
      "frames",
    );
    console.log("Approval", resolve(result.dir, "../proofs/approval.png"));
    console.log(result.dir);
  } else throw Error("Unknown action");
} catch (e) {
  console.error(
    stop.signal.aborted
      ? "Canceled"
      : e instanceof Error
        ? e.message
        : "Build failed",
  );
  process.exitCode = 1;
}
