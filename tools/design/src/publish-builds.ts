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

/** The font tags a build uses: every <link> to fonts.googleapis.com or fonts.gstatic.com. */
export const FONT_LINK =
  /<link\b[^>]*\bhref="https:\/\/fonts\.(?:googleapis|gstatic)\.com[^"]*"[^>]*>\s*/g;

// A current Chrome user agent, so Google serves woff2 split by unicode range.
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("");

async function inlineFonts(cssUrl: string, chars: string): Promise<string> {
  const url = `${cssUrl}&text=${encodeURIComponent(chars)}`;
  const css = await (await fetch(url, { headers: { "user-agent": UA } })).text();
  if (!css.includes("@font-face")) throw new Error(`No fonts from ${cssUrl}`);
  const kept: string[] = [];
  for (const [block] of css.matchAll(/@font-face\s*\{[^}]*\}/g)) {
    let face = block;
    for (const [, url] of block.matchAll(/url\((https:[^)]+)\)/g)) {
      if (!url) continue;
      const bytes = Buffer.from(await (await fetch(url)).arrayBuffer());
      face = face.replace(url, `data:font/woff2;base64,${bytes.toString("base64")}`);
    }
    kept.push(face);
  }
  return kept.join("\n");
}

mkdirSync(out, { recursive: true });
for (const arm of arms) {
  const dir = resolve(runDir, arm);
  mkdirSync(resolve(out, arm), { recursive: true });
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".html"))) {
    const src = readFileSync(resolve(dir, file), "utf8");
    const cssUrls = [...src.matchAll(FONT_LINK)]
      .map((m) => m[0].match(/href="([^"]+)"/)?.[1] ?? "")
      .filter((u) => u.startsWith("https://fonts.googleapis.com/css"))
      .map((u) => u.replace(/&amp;/g, "&"));
    const chars = [...new Set(ASCII + src.replace(/\s/g, ""))].sort().join("");
    const faces = (await Promise.all(cssUrls.map((u) => inlineFonts(u, chars)))).join("\n");
    let first = true;
    const html = src.replace(FONT_LINK, () => {
      if (!first) return "";
      first = false;
      return `<style data-fonts="inlined from Google Fonts by tools/design publish-builds">\n${faces}\n</style>\n`;
    });
    writeFileSync(resolve(out, arm, file), html);
    console.log(
      `${arm}/${file}: ${cssUrls.length} font sheet(s), ${(html.length / 1024).toFixed(0)} KB`,
    );
  }
}
