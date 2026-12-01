// Shared locations for the preview pipeline. Everything lives under tools/previews/ so the tool
// works from any checkout without reaching into other workspaces.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PREVIEWS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DIST = path.join(PREVIEWS, "dist");
export const TEMPLATE = path.join(PREVIEWS, "template");
export const RUNTIME = path.join(PREVIEWS, "pipeline/runtime");
export const OVERRIDES = path.join(PREVIEWS, "overrides");
/** Per-library resumable status files (gitignored with the rest of .work/). */
export const STATUS_DIR = path.join(PREVIEWS, ".work/_status");

/**
 * Copy a directory tree. Uses copy-on-write clones where the filesystem supports them
 * (APFS on macOS, btrfs/xfs on Linux) so cloning the template's node_modules is cheap.
 */
export function cloneDir(from, to) {
  const flags = process.platform === "darwin" ? ["-cR"] : ["-R", "--reflink=auto"];
  execFileSync("cp", [...flags, from, to]);
}

/** Install the sandbox template's dependencies once (it ships without a lockfile). */
export function ensureTemplateInstalled() {
  if (fs.existsSync(path.join(TEMPLATE, "node_modules/.bin/vite"))) return;
  execFileSync("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error"], {
    cwd: TEMPLATE,
    stdio: "inherit",
  });
}
