// Copy benchmark builds into the web app so /design can show them live, in sandboxed frames.
//   bun run publish-builds <runDir> <arm>... [--out ../../apps/web/public/media/design/builds]
// The only change is font delivery: each Google Fonts <link> (and its preconnects) is replaced by an
// inline <style> with the same faces as data URIs, subset by Google (`&text=`) to the characters the
// build can show: printable ASCII plus every character in its source, which covers what its
// scripts generate. A frame sandboxed
// without allow-same-origin can't fetch our fonts, and visitors' browsers shouldn't call Google for
// a demo. Layout, copy, CSS and scripts stay byte-for-byte; apps/web tests check that.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { parseArgs } from "node:util";
import { withInlinedFonts } from "./fonts.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { out: { type: "string" } },
});
const [runDir, ...arms] = positionals;
if (!runDir || !arms.length) {
  console.error("usage: bun run publish-builds <runDir> <arm>... [--out dir]");
  process.exit(2);
}
const run = basename(resolve(runDir));
const out = resolve(
  values.out ?? resolve(import.meta.dir, "../../../apps/web/public/media/design/builds"),
  run,
);

mkdirSync(out, { recursive: true });
for (const arm of arms) {
  const dir = resolve(runDir, arm);
  mkdirSync(resolve(out, arm), { recursive: true });
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".html"))) {
    const html = await withInlinedFonts(
      readFileSync(resolve(dir, file), "utf8"),
      "tools/design publish-builds",
    );
    writeFileSync(resolve(out, arm, file), html);
    console.log(`${arm}/${file}: ${(html.length / 1024).toFixed(0)} KB`);
  }
}
