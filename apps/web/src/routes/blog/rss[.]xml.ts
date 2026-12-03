import { createFileRoute } from "@tanstack/react-router";
import { PUBLIC_CACHE_CONTROL } from "../../lib/http-policy.ts";
import { canonicalUrl } from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";
import { type BlogPostSummary, listBlogPosts } from "../../lib/wordpress.server.ts";

const FEED_SIZE = 25;
const DESCRIPTION =
  "Deep dives on open-source UI libraries, bundle benchmarks, accessibility, and building with Kesai.";

function escapeXml(value: string): string {
  return (
    value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;")
      // biome-ignore lint/suspicious/noControlCharactersInRegex: XML 1.0 forbids these characters
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
  );
}

function rfc822(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? new Date(0).toUTCString() : date.toUTCString();
}

function itemXml(post: BlogPostSummary): string {
  const link = canonicalUrl(site.SITE_URL, `/blog/${post.slug}`);
  const lines = [
    "    <item>",
    `      <title>${escapeXml(post.title)}</title>`,
    `      <link>${escapeXml(link)}</link>`,
    `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
    `      <pubDate>${rfc822(post.publishedAt)}</pubDate>`,
    `      <description>${escapeXml(post.excerpt)}</description>`,
  ];
  if (post.author) lines.push(`      <dc:creator>${escapeXml(post.author.name)}</dc:creator>`);
  for (const category of post.categories) {
    lines.push(`      <category>${escapeXml(category.name)}</category>`);
  }
  if (post.featuredImage) {
    lines.push(`      <media:content url="${escapeXml(post.featuredImage.url)}" medium="image" />`);
  }
  lines.push("    </item>");
  return lines.join("\n");
}

/** `/blog/rss.xml`: RSS 2.0 feed of the latest WordPress.com posts, linked to kesai.dev/blog. */
export const Route = createFileRoute("/blog/rss.xml")({
  server: {
    handlers: {
      GET: async () => {
        const data = await listBlogPosts({ perPage: FEED_SIZE });
        if (!data.configured) {
          return new Response("No blog is configured.\n", {
            status: 404,
            headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
          });
        }
        const blogUrl = canonicalUrl(site.SITE_URL, "/blog");
        const selfUrl = canonicalUrl(site.SITE_URL, "/blog/rss.xml");
        const newest = data.posts[0]?.updatedAt ?? data.posts[0]?.publishedAt;
        const body = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">',
          "  <channel>",
          `    <title>${escapeXml(`${site.SITE_NAME} Blog`)}</title>`,
          `    <link>${escapeXml(blogUrl)}</link>`,
          `    <description>${escapeXml(DESCRIPTION)}</description>`,
          "    <language>en</language>",
          `    <atom:link href="${escapeXml(selfUrl)}" rel="self" type="application/rss+xml" />`,
          ...(newest ? [`    <lastBuildDate>${rfc822(newest)}</lastBuildDate>`] : []),
          "    <ttl>60</ttl>",
          ...data.posts.map(itemXml),
          "  </channel>",
          "</rss>",
          "",
        ].join("\n");
        return new Response(body, {
          headers: {
            "content-type": "application/rss+xml; charset=utf-8",
            // A brief outage must not pin an empty feed at the edge.
            "cache-control": data.unavailable ? "no-store" : PUBLIC_CACHE_CONTROL,
          },
        });
      },
    },
  },
});
