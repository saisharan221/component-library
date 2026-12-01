import rss from "@astrojs/rss";
import { posts } from "@/lib/blog";
import { SITE_NAME, SITE_URL } from "../../../../../site.config.ts";

export async function GET() {
  return rss({
    title: `${SITE_NAME} blog`,
    description: "Notes on building live component previews and choosing UI components.",
    site: SITE_URL,
    items: (await posts()).map((p) => ({ title: p.postTitle, description: p.description, pubDate: new Date(p.date), link: `/blog/${p.slug}` })),
  });
}
