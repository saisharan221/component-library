// Inline a build's Google Fonts: each <link> to fonts.googleapis.com / fonts.gstatic.com becomes one
// inline <style> with the same faces as data URIs, subset by Google (`&text=`) to the characters the
// build can show (printable ASCII plus every character in its source, which covers what its scripts
// generate). Nothing else in the file changes. Used by publish-builds and human-set.
/** The font tags a build uses: every <link> to fonts.googleapis.com or fonts.gstatic.com. */
export const FONT_LINK =
  /<link\b[^>]*\bhref="https:\/\/fonts\.(?:googleapis|gstatic)\.com[^"]*"[^>]*>\s*/g;

// A current Chrome user agent, so Google serves woff2 split by unicode range.
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("");

async function fetchFaces(cssUrl: string, chars: string): Promise<string> {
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

/** The build with its Google Fonts inlined; every other byte as written. */
export async function withInlinedFonts(src: string, tag = "tools/design"): Promise<string> {
  const cssUrls = [...src.matchAll(FONT_LINK)]
    .map((m) => m[0].match(/href="([^"]+)"/)?.[1] ?? "")
    .filter((u) => u.startsWith("https://fonts.googleapis.com/css"))
    .map((u) => u.replace(/&amp;/g, "&"));
  const chars = [...new Set(ASCII + src.replace(/\s/g, ""))].sort().join("");
  const faces = (await Promise.all(cssUrls.map((u) => fetchFaces(u, chars)))).join("\n");
  let first = true;
  return src.replace(FONT_LINK, () => {
    if (!first) return "";
    first = false;
    return `<style data-fonts="inlined from Google Fonts by ${tag}">\n${faces}\n</style>\n`;
  });
}
