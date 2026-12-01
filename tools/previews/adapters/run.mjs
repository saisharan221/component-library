// 03.8 non-registry adapters.
//   bun run src/build.ts --adapters                      every npm and html library
//   bun run src/build.ts --adapters --adapter html       only html libraries
//   bun run src/build.ts --adapters --only mui,uiverse   only these slugs
// (src/build.ts prepares REGISTRY_DATA_DIR, then runs this file with node.)
// Writes dist/<slug>/… and .work/_status/<slug>.json, then folds them into the manifest
// with `node build.mjs --manifest`. Working files live in tools/previews/.work-adapters/.
import { execFileSync } from "node:child_process";
import path from "node:path";
import { Gate } from "../pipeline/gate.mjs";
import { DIST, log, PREVIEWS, recordLibraryFailure } from "./common.mjs";
import { buildHtmlLibrary, LIBS as HTML_LIBS } from "./html/build.mjs";
import { buildNpmLibrary, LIBS as NPM_LIBS } from "./npm/build.mjs";

const args = process.argv.slice(2);
const flag = (n) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? (args[i + 1] ?? true) : undefined;
};
const only = typeof flag("only") === "string" ? flag("only").split(",") : null;
const adapter = flag("adapter");

const jobs = [
  ...(adapter && adapter !== "npm"
    ? []
    : Object.keys(NPM_LIBS).map((slug) => ({
        slug,
        adapter: "npm",
        run: (g) => buildNpmLibrary(slug, g),
      }))),
  ...(adapter && adapter !== "html"
    ? []
    : Object.keys(HTML_LIBS).map((slug) => ({
        slug,
        adapter: "html",
        run: (g) => buildHtmlLibrary(slug, g),
      }))),
].filter((j) => !only || only.includes(j.slug));

const gate = new Gate(DIST);
await gate.start();
try {
  for (const job of jobs) {
    try {
      await job.run(gate);
    } catch (error) {
      recordLibraryFailure(
        job.slug,
        job.adapter,
        `adapter crash: ${String(error.message).split("\n")[0].slice(0, 160)}`,
      );
    }
  }
} finally {
  await gate.stop();
}
if (!flag("no-manifest"))
  log(
    "manifest",
    execFileSync(process.execPath, [path.join(PREVIEWS, "build.mjs"), "--manifest"], {
      cwd: PREVIEWS,
      encoding: "utf8",
    }).trim(),
  );
