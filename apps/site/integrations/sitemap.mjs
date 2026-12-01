// Sitemap from the built HTML itself: a page is listed only if it is indexable (no robots noindex),
// under its canonical URL, with lastmod from <html data-lastmod>. This keeps the sitemap, the
// canonicals and the noindex guards from ever disagreeing.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PER_FILE = 45_000;

export default function sitemap() {
  return {
    name: "cc-sitemap",
    hooks: {
      "astro:build:done": ({ dir, logger }) => {
        const out = fileURLToPath(dir);
        const entries = [];
        for (const rel of fs.readdirSync(out, { recursive: true }).map(String)) {
          if (!rel.endsWith(".html") || rel === "404.html") continue;
          const html = fs.readFileSync(path.join(out, rel), "utf8");
          if (/<meta[^>]+name="robots"[^>]+content="[^"]*noindex/i.test(html)) continue;
          const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
          if (!canonical) continue;
          const lastmod = html.match(/<html[^>]+data-lastmod="([^"]+)"/)?.[1];
          entries.push({ loc: canonical, lastmod });
        }
        entries.sort((a, b) => a.loc.localeCompare(b.loc));
        const origin = new URL(entries[0]?.loc ?? "http://localhost").origin;
        const files = [];
        for (let i = 0; i < entries.length; i += PER_FILE) {
          const name = `sitemap-${files.length}.xml`;
          const body = entries
            .slice(i, i + PER_FILE)
            .map((e) => `<url><loc>${e.loc}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ""}</url>`)
            .join("");
          fs.writeFileSync(path.join(out, name), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`);
          files.push(name);
        }
        const index = files.map((f) => `<sitemap><loc>${origin}/${f}</loc></sitemap>`).join("");
        fs.writeFileSync(path.join(out, "sitemap-index.xml"), `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${index}</sitemapindex>`);
        logger.info(`${entries.length} indexable URLs in ${files.length} sitemap file(s)`);
      },
    },
  };
}
