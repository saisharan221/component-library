// 03.8 non-registry adapters.
//   node apps/previews/adapters/run.mjs                      every npm and html library
//   node apps/previews/adapters/run.mjs --adapter html       only html libraries
//   node apps/previews/adapters/run.mjs --only mui,uiverse   only these slugs
// Writes dist/<slug>/… and .overnight/previews/<slug>.json, then folds them into the manifest
// with `node build.mjs --manifest`. Working files live in apps/previews/.work-adapters/.
import { execFileSync } from "node:child_process";
import path from "node:path";
import { Gate } from "../pipeline/gate.mjs";
import { DIST, PREVIEWS, log, recordLibraryFailure } from "./common.mjs";
import { LIBS as HTML_LIBS, buildHtmlLibrary } from "./html/build.mjs";
import { LIBS as NPM_LIBS, buildNpmLibrary } from "./npm/build.mjs";

const args = process.argv.slice(2);
const flag = (n) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] ?? true : undefined;
};
const only = typeof flag("only") === "string" ? flag("only").split(",") : null;
const adapter = flag("adapter");

const jobs = [
  ...(adapter && adapter !== "npm" ? [] : Object.keys(NPM_LIBS).map((slug) => ({ slug, adapter: "npm", run: (g) => buildNpmLibrary(slug, g) }))),
  ...(adapter && adapter !== "html" ? [] : Object.keys(HTML_LIBS).map((slug) => ({ slug, adapter: "html", run: (g) => buildHtmlLibrary(slug, g) }))),
].filter((j) => !only || only.includes(j.slug));

const gate = new Gate(DIST);
await gate.start();
try {
  for (const job of jobs) {
    try {
      await job.run(gate);
    } catch (error) {
      recordLibraryFailure(job.slug, job.adapter, `adapter crash: ${String(error.message).split("\n")[0].slice(0, 160)}`);
    }
  }
} finally {
  await gate.stop();
}
if (!flag("no-manifest")) log("manifest", execFileSync(process.execPath, [path.join(PREVIEWS, "build.mjs"), "--manifest"], { cwd: PREVIEWS, encoding: "utf8" }).trim());
