import path from "node:path";
import { fileURLToPath } from "node:url";

/** tools/previews/ */
export const PREVIEWS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DIST_DIR = path.join(PREVIEWS_DIR, "dist");
export const MANIFEST_PATH = path.join(DIST_DIR, "manifest.json");
/** Where the registry is exported when it is read from `@cc/db`. */
export const DB_EXPORT_DIR = path.join(PREVIEWS_DIR, ".work/_registry");

export function hasFlag(argv: readonly string[], name: string): boolean {
  return argv.includes(`--${name}`);
}
