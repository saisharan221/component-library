import path from "node:path";
import { fileURLToPath } from "node:url";

/** tools/sites/ */
export const SITES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** Reviewed site JSON and screenshots, committed to git. */
export const CONTENT_DIR = path.join(SITES_DIR, "content");
/** Downloaded preview thumbnails and review sheets (gitignored). */
export const CACHE_DIR = path.join(SITES_DIR, ".cache");
/** Publishable bundle: hashed images under `sites/` and `rows.json` (gitignored). */
export const DIST_DIR = path.join(SITES_DIR, "dist");

export function hasFlag(argv: readonly string[], name: string): boolean {
  return argv.includes(`--${name}`);
}

/** `--name value` or `--name=value`. */
export function flagValue(argv: readonly string[], name: string): string | undefined {
  const eq = argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const i = argv.indexOf(`--${name}`);
  const next = i >= 0 ? argv[i + 1] : undefined;
  return next && !next.startsWith("--") ? next : undefined;
}

/** `--only grafana,gitlab` → ["grafana", "gitlab"]. */
export function onlyList(argv: readonly string[]): string[] {
  return (flagValue(argv, "only") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
