import { existsSync, lstatSync, readFileSync } from "node:fs";
import { resolve, join, relative, isAbsolute, sep } from "node:path";
export class StoreError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409 | 500 = 400,
  ) {
    super(message);
  }
}
export function within(base: string, ...parts: string[]) {
  if (lstatSync(base).isSymbolicLink())
    throw new StoreError("Linked paths are not supported");
  const file = resolve(base, ...parts);
  const path = relative(base, file);
  if (isAbsolute(path) || path.split(sep).includes(".."))
    throw new StoreError("Invalid local path");
  let cursor = base;
  for (const part of path.split(sep)) {
    cursor = join(cursor, part);
    try {
      const stat = lstatSync(cursor);
      if (stat.isSymbolicLink() || (stat.isFile() && stat.nlink > 1))
        throw new StoreError("Linked paths are not supported");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
  }
  return file;
}
export function read(base: string, path: string, max = 512 * 1024) {
  const file = within(base, path);
  if (!existsSync(file))
    throw new StoreError("Missing project file " + path, 404);
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size > max)
    throw new StoreError("Invalid size or type for " + path);
  return readFileSync(file);
}
export function readJSON(base: string, path: string): unknown {
  try {
    return JSON.parse(read(base, path).toString("utf8"));
  } catch (e) {
    if (e instanceof StoreError) throw e;
    throw new StoreError("Invalid JSON in " + path);
  }
}
