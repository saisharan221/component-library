import { createFileRoute } from "@tanstack/react-router";
import { canonicalUrl } from "../lib/seo.ts";
import { site } from "../lib/site.ts";

const STATIC_PATHS = ["/", "/compare", "/libraries"];

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: () => {
        const siteUrl = site.SITE_URL;
        // TODO(migration): append /compare/<type>, /libraries/<slug> and /c/<lib>/<item>
        // URLs (with lastmod from `updatedAt`) by querying via `withDb()` from ../lib/db.server.ts.
        const urls = STATIC_PATHS.map(
          (path) => `  <url><loc>${escapeXml(canonicalUrl(siteUrl, path))}</loc></url>`,
        );
        const body = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          ...urls,
          "</urlset>",
          "",
        ].join("\n");
        return new Response(body, {
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
