import { createFileRoute } from "@tanstack/react-router";
import { getSitemapEntries, type SitemapEntry } from "../lib/catalog.server.ts";
import { PUBLIC_CACHE_CONTROL } from "../lib/http-policy.ts";
import { canonicalUrl } from "../lib/seo.ts";
import { site } from "../lib/site.ts";
import { getSitesSitemapEntries } from "../lib/sites.server.ts";
import { getBlogSitemapEntries } from "../lib/wordpress.server.ts";

const STATIC_PATHS = [
  "/",
  "/compare",
  "/components",
  "/libraries",
  "/sites",
  "/design",
  "/design/tells",
  "/about",
  "/about/methodology",
  "/submit",
];

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function urlTag(siteUrl: string, entry: SitemapEntry): string {
  const loc = `<loc>${escapeXml(canonicalUrl(siteUrl, entry.path))}</loc>`;
  const lastmod = entry.lastmod
    ? `<lastmod>${escapeXml(entry.lastmod.slice(0, 10))}</lastmod>`
    : "";
  return `  <url>${loc}${lastmod}</url>`;
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const siteUrl = site.SITE_URL;
        // Dynamic /compare/<type>, /libraries/<slug> and /c/<lib>/<item> URLs (paths already
        // encoded with encodePathSegment / encodeSplatPath); empty when no DB is configured.
        // Blog entries (/blog and /blog/<slug>) are empty until CMS_ORIGIN is configured.
        const [dynamic, blog, siteEntries] = await Promise.all([
          getSitemapEntries(),
          getBlogSitemapEntries(),
          getSitesSitemapEntries(),
        ]);
        const entries: SitemapEntry[] = [
          ...STATIC_PATHS.map((path) => ({ path, lastmod: null })),
          ...blog,
          ...siteEntries,
          ...dynamic,
        ];
        const body = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          ...entries.map((entry) => urlTag(siteUrl, entry)),
          "</urlset>",
          "",
        ].join("\n");
        return new Response(body, {
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": PUBLIC_CACHE_CONTROL,
          },
        });
      },
    },
  },
});
