import {
  copyFileSync,
  existsSync,
  mkdirSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { z } from "zod";
import { packageId, type Manifest } from "../core/manifest";
import { readJSON, read, within } from "./files";
import { members, verifyFiles, videoLimit } from "./payload";
import { verifyMovie } from "./movie";

const pin = z.strictObject({
  id: packageId,
  digest: z.string().regex(/^[a-f0-9]{64}$/),
});
const history = z.array(pin).min(1).max(2);
const digest = (manifest: Manifest) =>
  createHash("sha256").update(JSON.stringify(manifest)).digest("hex");

async function validate(dir: string) {
  const manifest = await verifyFiles(dir);
  if (manifest.files[1].bytes > 3600000)
    throw Error("Lighting exceeds the export limit");
  verifyMovie(read(dir, "video.mp4", videoLimit), manifest.video);
  return manifest;
}

export class Installation {
  readonly root: string;
  readonly choices = new Map<string, Manifest>();
  warning = "";
  private switching = false;
  private prior: z.infer<typeof history> = [];
  get active() {
    return this.prior[0]?.id;
  }
  constructor(readonly home: string) {
    mkdirSync(home, { recursive: true });
    this.root = within(home, "packages");
    mkdirSync(this.root, { recursive: true });
  }
  private async install(path: string) {
    const source = realpathSync(path);
    const m = await validate(source);
    const dest = within(this.root, m.packageId);
    if (existsSync(dest)) {
      if (digest(await validate(dest)) !== digest(m))
        throw Error("Package ID already used");
    } else {
      const temp = within(this.root, ".pending-" + crypto.randomUUID());
      mkdirSync(temp);
      try {
        for (const name of ["manifest.json", ...members])
          copyFileSync(within(source, name), join(temp, name));
        if (digest(await validate(temp)) !== digest(m))
          throw Error("Transfer changed");
        renameSync(temp, dest);
      } catch (e) {
        rmSync(temp, { force: true, recursive: true });
        throw e;
      }
    }
    this.choices.set(m.packageId, m);
  }
  async open(input?: string) {
    if (input)
      try {
        await this.install(input);
      } catch {
        this.warning =
          "Package rejected. Check the four files and video timing, then retry.";
      }
    if (existsSync(within(this.home, "active.json"))) {
      try {
        const saved = history.parse(readJSON(this.home, "active.json"));
        for (const entry of saved) {
          try {
            const manifest = await validate(within(this.root, entry.id));
            if (
              manifest.packageId !== entry.id ||
              digest(manifest) !== entry.digest
            )
              throw Error();
            this.choices.set(entry.id, manifest);
            this.prior.push(entry);
          } catch {
            this.warning ||=
              "A saved package is missing or damaged. Check the installation.";
          }
        }
      } catch {
        this.warning ||=
          "Cannot read the active selection. Reimport a verified package.";
      }
    }
  }
  async activate(id: string) {
    const current = this.choices.get(id);
    if (!current || this.switching) throw Error("Unavailable selection");
    const temp = within(this.home, ".active-" + crypto.randomUUID());
    this.switching = true;
    try {
      const hash = digest(await validate(within(this.root, id)));
      if (hash !== digest(current)) throw Error("Package changed");
      const order = [
        { id, digest: hash },
        ...this.prior.filter((x) => x.id !== id),
      ].slice(0, 2);
      writeFileSync(temp, JSON.stringify(order), { flag: "wx", flush: true });
      renameSync(temp, within(this.home, "active.json"));
      this.prior = order;
      const previous = this.choices.get(order[1]?.id);
      this.choices.clear();
      this.choices.set(id, current);
      if (previous) this.choices.set(previous.packageId, previous);
    } finally {
      this.switching = false;
      rmSync(temp, { force: true });
    }
  }
}
