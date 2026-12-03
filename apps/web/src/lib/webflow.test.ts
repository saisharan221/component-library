import { describe, expect, it } from "bun:test";
import {
  createWebflowClient,
  mapWebflowItem,
  slugifyCategory,
  stableNumericId,
  type WebflowCmsItem,
} from "./webflow.server.ts";

const SAMPLE_ITEMS: WebflowCmsItem[] = [
  {
    id: "6b11854ee05ed57537d7dab0",
    lastPublished: "2026-12-03T15:00:00.000Z",
    lastUpdated: "2026-12-03T15:05:00.000Z",
    createdOn: "2026-12-03T14:55:00.000Z",
    isArchived: false,
    isDraft: false,
    fieldData: {
      name: "Introducing Kesai &amp; Live Benchmarks",
      slug: "introducing-kesai",
      "post-summary": "Compare 115 live UI components side by side.",
      "post-body":
        '<p>Hello <strong>world</strong>.</p><script>alert(1)</script><p><a href="javascript:evil()">bad</a></p>',
      "main-image": {
        url: "https://cdn.prod.website-files.com/abc/hero.webp",
        alt: "Kesai Hero",
      },
      category: "Announcements",
      author: "Sai Sharan",
      "published-date": "2026-12-03T15:00:00.000Z",
    },
  },
  {
    id: "6b11854ee05ed57537d7dab1",
    lastPublished: "2026-12-02T10:00:00.000Z",
    isArchived: false,
    isDraft: false,
    fieldData: {
      name: "Shadcn vs Mantine",
      slug: "shadcn-vs-mantine",
      "post-body": "<p>Bundle comparison between shadcn/ui and Mantine.</p>",
      category: "Comparisons",
      author: "Sai Sharan",
    },
  },
  {
    id: "6b11854ee05ed57537d7dab2",
    isArchived: false,
    isDraft: true,
    fieldData: {
      name: "Draft Post",
      slug: "draft-post",
      "post-body": "<p>Should not appear.</p>",
    },
  },
];

describe("webflow CMS mapping", () => {
  it("maps live Webflow items, decodes entities, and strips XSS", () => {
    const first = SAMPLE_ITEMS[0];
    expect(first).toBeDefined();
    const mapped = mapWebflowItem(first as WebflowCmsItem, "https://kesai.dev");
    expect(mapped).not.toBeNull();
    expect(mapped?.title).toBe("Introducing Kesai & Live Benchmarks");
    expect(mapped?.slug).toBe("introducing-kesai");
    expect(mapped?.excerpt).toBe("Compare 115 live UI components side by side.");
    expect(mapped?.contentHtml).not.toContain("<script>");
    expect(mapped?.contentHtml).not.toContain("javascript:");
    expect(mapped?.contentMarkdown).toContain("Hello **world**.");
    expect(mapped?.featuredImage).toEqual({
      url: "https://cdn.prod.website-files.com/abc/hero.webp",
      alt: "Kesai Hero",
      width: null,
      height: null,
    });
    expect(mapped?.categories).toEqual([{ slug: "announcements", name: "Announcements" }]);
    expect(mapped?.author).toEqual({ name: "Sai Sharan", avatarUrl: null });
  });

  it("skips drafts, archived items, and invalid slugs", () => {
    expect(mapWebflowItem(SAMPLE_ITEMS[2] as WebflowCmsItem, "https://kesai.dev")).toBeNull();
    expect(
      mapWebflowItem(
        { id: "x", isArchived: true, fieldData: { name: "Old", slug: "old" } },
        "https://kesai.dev",
      ),
    ).toBeNull();
    expect(
      mapWebflowItem({ id: "x", fieldData: { name: "Bad", slug: "../bad" } }, "https://kesai.dev"),
    ).toBeNull();
  });

  it("slugifies categories and derives deterministic numeric ids", () => {
    expect(slugifyCategory("UI Benchmarks & Guides")).toBe("ui-benchmarks-guides");
    expect(stableNumericId("6b11854ee05ed57537d7dab0")).toBe(
      stableNumericId("6b11854ee05ed57537d7dab0"),
    );
    expect(stableNumericId("a")).not.toBe(stableNumericId("b"));
  });
});

describe("createWebflowClient", () => {
  it("lists, filters by category, fetches detail with related posts, and builds sitemap", async () => {
    let fetchCalls = 0;
    const client = createWebflowClient({
      apiToken: "test-token",
      collectionId: "col-123",
      siteUrl: "https://kesai.dev",
      fetch: async (url, init) => {
        fetchCalls += 1;
        expect(url).toContain("/collections/col-123/items/live");
        expect((init?.headers as Record<string, string>)?.authorization).toBe("Bearer test-token");
        return Response.json({
          items: SAMPLE_ITEMS,
          pagination: { limit: 100, offset: 0, total: SAMPLE_ITEMS.length },
        });
      },
    });
    expect(client).not.toBeNull();

    const index = await client?.listPosts({ page: 1, perPage: 12 });
    expect(index?.configured).toBe(true);
    expect(index?.posts.map((p) => p.slug)).toEqual(["introducing-kesai", "shadcn-vs-mantine"]);
    expect(index?.categories.map((c) => c.slug)).toEqual(["announcements", "comparisons"]);

    const filtered = await client?.listPosts({ category: "comparisons" });
    expect(filtered?.posts.map((p) => p.slug)).toEqual(["shadcn-vs-mantine"]);

    const detail = await client?.getPost("introducing-kesai");
    expect(detail?.post?.slug).toBe("introducing-kesai");
    expect(detail?.related.map((r) => r.slug)).toEqual(["shadcn-vs-mantine"]);

    const sitemap = await client?.sitemapEntries();
    expect(sitemap?.map((e) => e.path)).toEqual([
      "/blog",
      "/blog/introducing-kesai",
      "/blog/shadcn-vs-mantine",
    ]);

    // All four operations shared one cached fetch.
    expect(fetchCalls).toBe(1);
  });

  it("degrades gracefully with unavailable=true on upstream HTTP errors", async () => {
    const client = createWebflowClient({
      apiToken: "test-token",
      collectionId: "col-123",
      siteUrl: "https://kesai.dev",
      log: () => {},
      fetch: async () => new Response("rate limited", { status: 429 }),
    });
    const index = await client?.listPosts();
    expect(index?.configured).toBe(true);
    expect(index?.unavailable).toBe(true);
    expect(index?.posts).toEqual([]);
  });
});
