// Library marks: each library's own icon (apple-touch-icon, then rel=icon, then /favicon.ico),
// taken from its homepage HTML (cached by ingest), normalised to a 64px PNG with sharp.
// Writes packages/registry/data/logos/<slug>.png and data/logos.json (slug → true). Libraries
// without a usable icon (or with a tiny/blank one) get none; the site then shows the name only.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { get, limiter, REPO_ROOT } from "./lib/net.mjs";

const DATA = path.join(REPO_ROOT, "packages/registry/data");
const OUT = path.join(DATA, "logos");
fs.mkdirSync(OUT, { recursive: true });
const libraries = JSON.parse(fs.readFileSync(path.join(DATA, "libraries.json"), "utf8"));
const limit = limiter(8);

function iconCandidates(html, base) {
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
  const pick = (re) =>
    links
      .filter((l) => re.test(l.match(/rel=["']([^"']+)["']/i)?.[1] ?? ""))
      .map((l) => ({ href: l.match(/href=["']([^"']+)["']/i)?.[1], size: Number(l.match(/sizes=["'](\d+)/i)?.[1] ?? 0) }))
      .filter((x) => x.href)
      .sort((a, b) => b.size - a.size)
      .map((x) => new URL(x.href, base).toString());
  return [...pick(/apple-touch-icon/i), ...pick(/(^|\s)icon(\s|$)/i), new URL("/favicon.ico", base).toString()];
}

async function fetchBinary(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { "user-agent": "component-library-indexer" } });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 100 ? buf : null;
  } catch {
    return null;
  }
}

const found = {};
await Promise.all(
  libraries.map((l) =>
    limit(async () => {
      const out = path.join(OUT, `${l.slug}.png`);
      if (fs.existsSync(out)) return void (found[l.slug] = true);
      const page = await get(l.homepage, { bucket: "homepages", timeoutMs: 10_000, retries: 1 });
      if (!page.ok || !page.body) return;
      for (const url of iconCandidates(page.body, page.url ?? l.homepage).slice(0, 4)) {
        const buf = await fetchBinary(url);
        if (!buf) continue;
        // SVGs with <text> (often emoji) can abort the SVG renderer; skip them.
        if (/<svg/i.test(buf.subarray(0, 512).toString()) && /<text/i.test(buf.toString())) continue;
        try {
          const img = sharp(buf, { density: 300 });
          const meta = await img.metadata();
          if (!meta.width || meta.width < 16) continue;
          const png = await img.resize(64, 64, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
          const { channels } = await sharp(png).stats();
          // Skip fully transparent or single-colour images (placeholder favicons).
          if (channels.every((c) => c.stdev < 2)) continue;
          fs.writeFileSync(out, png);
          found[l.slug] = true;
          return;
        } catch {
          // not an image sharp can read (e.g. some .ico); try the next candidate
        }
      }
    }),
  ),
);
fs.writeFileSync(path.join(DATA, "logos.json"), JSON.stringify(found, null, 1) + "\n");
console.log(`logos: ${Object.keys(found).length} of ${libraries.length}`);
