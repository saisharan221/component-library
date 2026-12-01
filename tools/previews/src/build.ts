/**
 * Preview pipeline entrypoint.
 *
 *   bun run build-previews                      registry previews (hero + full), cards, open-state
 *                                               thumbnails, stage tones → dist/ + dist/manifest.json
 *   bun run build-previews --only a,b           only these library slugs (passed to build.mjs)
 *   bun run build-previews --adapters           npm + html adapter libraries (adapters/run.mjs)
 *   bun run build-previews --manifest           only rewrite dist/manifest.json from status files
 *   bun run build-previews --export-registry    only resolve/export registry data, then exit
 *
 * The pipeline itself (`build.mjs`, `pipeline/*`, `adapters/*`) runs under Node so Playwright
 * and sharp behave exactly as upstream; this wrapper resolves `REGISTRY_DATA_DIR` first (from
 * the env or by exporting `@cc/db`), then upload with `upload-r2` and record with `sync-db`.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { getServerEnv } from "@cc/config";
import { hasFlag, PREVIEWS_DIR } from "./paths.ts";
import { resolveRegistryDataDir } from "./registry-data.ts";

const OWN_FLAGS = new Set(["--adapters", "--export-registry", "--skip-post"]);

function node(script: string, args: string[], env: NodeJS.ProcessEnv) {
  const res = spawnSync("node", [path.join(PREVIEWS_DIR, script), ...args], {
    cwd: PREVIEWS_DIR,
    env,
    stdio: "inherit",
  });
  if (res.status !== 0) {
    throw new Error(`[previews] ${script} exited with ${res.status ?? res.signal}`);
  }
}

async function main() {
  const argv = process.argv.slice(2);
  const passthrough = argv.filter((a) => !OWN_FLAGS.has(a));
  const dataDir = await resolveRegistryDataDir(getServerEnv());
  console.log(`[previews] registry data: ${dataDir}`);
  if (hasFlag(argv, "export-registry")) return;

  const env = { ...process.env, REGISTRY_DATA_DIR: dataDir };
  if (hasFlag(argv, "adapters")) {
    node("adapters/run.mjs", passthrough, env);
    return;
  }
  node("build.mjs", passthrough, env);
  if (hasFlag(argv, "manifest") || hasFlag(argv, "skip-post")) return;
  node("pipeline/cards.mjs", [], env);
  node("pipeline/open-thumbs.mjs", [], env);
  node("pipeline/tones.mjs", [], env);
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
