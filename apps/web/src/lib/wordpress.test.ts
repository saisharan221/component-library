import { describe, expect, it } from "bun:test";
import {
  cleanExcerpt,
  createWordPressClient,
  decodeHtmlEntities,
  embedPageUrl,
  estimateReadingMinutes,
  htmlToMarkdown,
  mapPostDetail,
  mapPostSummary,
  rewriteCmsUrl,
  sanitizeWordPressHtml,
  type WpPost,
  wpApiBase,
} from "./wordpress.server.ts";

const CMS = "https://kesai.wordpress.com";
const SITE = "https://kesai.dev";
const clean = (html: string) => sanitizeWordPressHtml(html, CMS, SITE);

describe("wpApiBase", () => {
  it("uses the WordPress.com public API directly for *.wordpress.com sites", () => {
    expect(wpApiBase("https://kesai.wordpress.com")).toEqual({
      primary: "https://public-api.wordpress.com/wp/v2/sites/kesai.wordpress.com",
      fallback: null,
    });
    expect(wpApiBase("https://Kesai.WordPress.com/")?.primary).toBe(
      "https://public-api.wordpress.com/wp/v2/sites/kesai.wordpress.com",
    );
  });

  it("tries WordPress.com first for custom domains, then the site's own wp-json", () => {
    expect(wpApiBase("https://cms.kesai.dev")).toEqual({
      primary: "https://public-api.wordpress.com/wp/v2/sites/cms.kesai.dev",
      fallback: "https://cms.kesai.dev/wp-json/wp/v2",
    });
    expect(wpApiBase("https://example.com/news/")?.fallback).toBe(
      "https://example.com/news/wp-json/wp/v2",
    );
  });

  it("returns null for missing or non-http origins", () => {
    expect(wpApiBase(undefined)).toBeNull();
    expect(wpApiBase("")).toBeNull();
    expect(wpApiBase("not a url")).toBeNull();
    expect(wpApiBase("ftp://kesai.wordpress.com")).toBeNull();
  });
});

describe("decodeHtmlEntities", () => {
  it("decodes the named entities WordPress emits", () => {
    expect(
      decodeHtmlEntities("Tom &amp; Jerry &lt;3 &gt; &quot;x&quot; &#039;y&#039; &apos;z&apos;"),
    ).toBe(`Tom & Jerry <3 > "x" 'y' 'z'`);
    expect(decodeHtmlEntities("a&nbsp;b &mdash; c &ndash; d&hellip;")).toBe("a b — c – d…");
    expect(decodeHtmlEntities("&lsquo;q&rsquo; &ldquo;qq&rdquo;")).toBe("‘q’ “qq”");
  });

  it("decodes decimal and hex numeric entities", () => {
    expect(decodeHtmlEntities("We&#8217;ve shipped it&#x2019;s &#X2014; done")).toBe(
      "We’ve shipped it’s — done",
    );
    expect(decodeHtmlEntities("&#128640;")).toBe("🚀");
  });

  it("decodes once and leaves unknown or invalid entities alone", () => {
    expect(decodeHtmlEntities("&amp;lt;")).toBe("&lt;");
    expect(decodeHtmlEntities("&bogus; &#0; &#xD800; & plain")).toBe(
      "&bogus; &#0; &#xD800; & plain",
    );
    expect(decodeHtmlEntities("")).toBe("");
  });
});

describe("estimateReadingMinutes", () => {
  it("counts words without tags at 220 wpm, minimum one minute", () => {
    expect(estimateReadingMinutes("")).toBe(1);
    expect(estimateReadingMinutes("<p>short</p>")).toBe(1);
    const words = Array.from({ length: 1100 }, (_, i) => `word${i}`).join(" ");
    expect(estimateReadingMinutes(`<p>${words}</p>`)).toBe(5);
    expect(estimateReadingMinutes(`<script>${words}</script><p>hi</p>`)).toBe(1);
  });
});

describe("sanitizeWordPressHtml", () => {
  it("drops dangerous elements together with their bodies", () => {
    const html = [
      "<p>keep</p>",
      "<script>alert(1)</script>",
      "<SCRIPT src=//evil.test/x.js></SCRIPT>",
      "<style>body{display:none}</style>",
      '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
      '<object data="evil.swf"><param name="x"></object>',
      '<embed src="evil.swf">',
      '<form action="/steal"><input name="pw"><textarea>t</textarea><button>go</button><select><option>1</option></select></form>',
      '<meta http-equiv="refresh" content="0;url=https://evil.test">',
      '<link rel="stylesheet" href="https://evil.test/x.css">',
      '<base href="https://evil.test/">',
      "<p>end</p>",
    ].join("");
    const out = clean(html);
    expect(out).toBe("<p>keep</p><p>end</p>");
  });

  it("treats a self-closed <script/> as still open, like browsers do", () => {
    expect(clean("<p>a</p><script/>alert(1)</script><p>b</p>")).toBe("<p>a</p><p>b</p>");
  });

  it("strips on* handlers and srcdoc attributes", () => {
    const out = clean(
      '<img src="https://kesai.files.wordpress.com/a.png" onerror="alert(1)" ONLOAD="x()"><p onclick="steal()" class="lead">hi</p><div srcdoc="x">d</div>',
    );
    expect(out).not.toMatch(/onerror|onload|onclick|srcdoc/i);
    expect(out).toContain('<p class="lead">hi</p>');
    expect(out).toContain('src="https://kesai.files.wordpress.com/a.png"');
  });

  it("neutralises javascript:, vbscript: and data:text/html URLs", () => {
    const out = clean(
      [
        '<a href="javascript:alert(1)">a</a>',
        '<a href="  JaVaScRiPt:alert(1)">b</a>',
        '<a href="java&#x09;script:alert(1)">c</a>',
        '<a href="jav&#x61;script:alert(1)">d</a>',
        '<a href="vbscript:msgbox(1)">e</a>',
        '<a href="data:text/html;base64,PHNjcmlwdD4=">f</a>',
        '<img src="data:text/html,<script>alert(1)</script>">',
        '<img src="data:image/png;base64,iVBORw0KGgo=">',
      ].join(""),
    );
    expect(out).not.toMatch(/javascript|vbscript|data:text/i);
    expect(out).toContain("<a>a</a>");
    expect(out).toContain('<img src="data:image/png;base64,iVBORw0KGgo="');
  });

  it("never lets malformed markup open a tag", () => {
    const out = clean('<p>1 < 2 and <a href="x</p><img src=x onerror=alert(1)>');
    expect(out).not.toMatch(/onerror/i);
    expect(out).toContain("1 &lt; 2");
    // Comments and conditional comments are dropped entirely.
    expect(clean("<!--<script>alert(1)</script>--><p>ok</p>")).toBe("<p>ok</p>");
  });

  it("drops svg and math (foreign content) with their bodies", () => {
    expect(
      clean('<svg><a xlink:href="javascript:alert(1)"><text>x</text></a></svg><p>ok</p>'),
    ).toBe("<p>ok</p>");
    expect(clean("<math><mtext><style><img src=x onerror=alert(1)></style></mtext></math>ok")).toBe(
      "ok",
    );
  });

  it("removes unsafe inline styles but keeps ordinary ones", () => {
    expect(clean('<p style="color:red">x</p>')).toBe('<p style="color:red">x</p>');
    expect(clean('<p style="width: expression(alert(1))">x</p>')).toBe("<p>x</p>");
    expect(clean('<p style="background:url(javascript:alert(1))">x</p>')).toBe("<p>x</p>");
  });

  it("re-escapes attribute values", () => {
    const out = clean(`<img alt='a "quoted" <b>' src="https://x.test/a.png?a=1&amp;b=2">`);
    expect(out).toContain('alt="a &quot;quoted&quot; &lt;b>"');
    expect(out).toContain('src="https://x.test/a.png?a=1&amp;b=2"');
  });

  it("rewrites internal CMS links to kesai.dev/blog", () => {
    const out = clean(
      [
        '<a href="https://kesai.wordpress.com/2026/12/my-post/">dated</a>',
        '<a href="https://kesai.wordpress.com/2026/12/03/other-post/#setup">daily</a>',
        '<a href="https://kesai.wordpress.com/plain-post/">plain</a>',
        '<a href="/relative-post/">relative</a>',
        '<a href="https://kesai.wordpress.com/category/guides/">category</a>',
        '<a href="https://kesai.wordpress.com/">home</a>',
        '<a href="https://kesai.wordpress.com/wp-content/uploads/a.pdf">file</a>',
        '<a href="https://kesai.wordpress.com/tag/react/">tag</a>',
        '<a href="https://github.com/x/y">external</a>',
      ].join(""),
    );
    expect(out).toContain('href="https://kesai.dev/blog/my-post"');
    expect(out).toContain('href="https://kesai.dev/blog/other-post#setup"');
    expect(out).toContain('href="https://kesai.dev/blog/plain-post"');
    expect(out).toContain('href="https://kesai.dev/blog/relative-post"');
    expect(out).toContain('href="https://kesai.dev/blog?category=guides"');
    expect(out).toContain('href="https://kesai.dev/blog">home');
    expect(out).toContain('href="https://kesai.wordpress.com/wp-content/uploads/a.pdf"');
    expect(out).toContain('href="https://kesai.wordpress.com/tag/react/"');
    expect(out).toContain('href="https://github.com/x/y"');
  });

  it("lazy-loads images and protects external _blank links", () => {
    const out = clean(
      '<img src="https://i0.wp.com/a.png"><img src="https://i0.wp.com/b.png" loading="eager"><a href="https://github.com" target="_blank">gh</a><a href="https://github.com" target="_blank" rel="nofollow">gh2</a>',
    );
    expect(out).toContain('<img src="https://i0.wp.com/a.png" loading="lazy" decoding="async" />');
    expect(out).toContain('<img src="https://i0.wp.com/b.png" loading="eager" decoding="async" />');
    expect(out).toContain('target="_blank" rel="noopener noreferrer"');
    expect(out).toContain('rel="nofollow noopener noreferrer"');
  });

  it("absolutises relative image and srcset URLs against the CMS", () => {
    const out = clean(
      '<img src="/wp-content/a.png" srcset="/wp-content/a.png 1x, javascript:x 2x">',
    );
    expect(out).toContain('src="https://kesai.wordpress.com/wp-content/a.png"');
    expect(out).not.toContain("srcset");
    expect(
      clean(
        '<img src="https://x.test/a.png" srcset="https://x.test/a.png?w=300 300w, https://x.test/a.png?w=600 600w">',
      ),
    ).toContain('srcset="https://x.test/a.png?w=300 300w, https://x.test/a.png?w=600 600w"');
  });

  it("turns an embedded iframe into a link to the media", () => {
    const out = clean(
      '<figure class="wp-block-embed"><iframe src="https://www.youtube.com/embed/abc123?version=3&amp;rel=1"></iframe></figure>',
    );
    expect(out).toContain('<a class="wp-embed-link" href="https://www.youtube.com/watch?v=abc123"');
    expect(out).toContain("Watch on YouTube");
    expect(out).not.toContain("<iframe");
  });
});

describe("embedPageUrl", () => {
  it("maps player URLs to their watch pages", () => {
    expect(embedPageUrl("https://www.youtube.com/embed/_K-ExOiEv40?version=3&start=12")).toBe(
      "https://www.youtube.com/watch?v=_K-ExOiEv40&t=12s",
    );
    expect(embedPageUrl("https://player.vimeo.com/video/76979871?h=1")).toBe(
      "https://vimeo.com/76979871",
    );
    expect(embedPageUrl("https://codepen.io/x/embed/abc")).toBe("https://codepen.io/x/embed/abc");
  });
});

describe("rewriteCmsUrl", () => {
  it("ignores other hosts, archives and year-only paths", () => {
    expect(rewriteCmsUrl("https://other.test/my-post/", CMS, SITE)).toBeNull();
    expect(rewriteCmsUrl("https://kesai.wordpress.com/2026/", CMS, SITE)).toBeNull();
    expect(rewriteCmsUrl("https://kesai.wordpress.com/author/sai/", CMS, SITE)).toBeNull();
    expect(rewriteCmsUrl("https://www.kesai.wordpress.com/my-post/", CMS, SITE)).toBe(
      "https://kesai.dev/blog/my-post",
    );
  });
});

describe("htmlToMarkdown", () => {
  it("converts headings, paragraphs and inline formatting", () => {
    const md = htmlToMarkdown(
      '<h1>Title</h1><h2 class="wp-block-heading">Section</h2><h3>Sub</h3><h5>Deep</h5><p>Some <strong>bold</strong>, <em>italic</em>, <code>npm i</code> and a <a href="https://kesai.dev/compare">link</a>.</p><p>We&#8217;re &amp; done</p>',
    );
    expect(md).toBe(
      [
        "# Title",
        "",
        "## Section",
        "",
        "### Sub",
        "",
        "#### Deep",
        "",
        "Some **bold**, _italic_, `npm i` and a [link](https://kesai.dev/compare).",
        "",
        "We’re & done",
        "",
      ].join("\n"),
    );
  });

  it("converts fenced code blocks with their language and keeps whitespace", () => {
    const md = htmlToMarkdown(
      '<pre class="wp-block-code"><code class="language-tsx">const a = 1;\n  if (a &lt; 2) {\n    run();\n  }</code></pre>',
    );
    expect(md).toBe("```tsx\nconst a = 1;\n  if (a < 2) {\n    run();\n  }\n```\n");
  });

  it("converts nested lists, blockquotes, images, figures and rules", () => {
    const md = htmlToMarkdown(
      [
        "<ul><li>One</li><li>Two<ul><li>Nested</li></ul></li></ul>",
        '<ol start="3"><li>Three</li><li>Four</li></ol>',
        '<blockquote class="wp-block-quote"><p>Quote line</p><cite>Someone</cite></blockquote>',
        '<figure class="wp-block-image"><img src="https://i0.wp.com/a.png" alt="A chart"><figcaption>Bundle sizes</figcaption></figure>',
        '<hr class="wp-block-separator">',
        "<p>line one<br>line two</p>",
      ].join(""),
    );
    expect(md).toContain("- One\n- Two\n  - Nested");
    expect(md).toContain("3. Three\n4. Four");
    expect(md).toContain("> Quote line\n>\n> _Someone_");
    expect(md).toContain("![A chart](https://i0.wp.com/a.png)\n\n_Bundle sizes_");
    expect(md).toContain("\n---\n");
    expect(md).toContain("line one  \nline two");
  });

  it("converts tables to GitHub-flavoured Markdown", () => {
    const md = htmlToMarkdown(
      '<figure class="wp-block-table"><table><thead><tr><th>Library</th><th>KB</th></tr></thead><tbody><tr><td>Radix</td><td>4.2</td></tr><tr><td>a|b</td><td>1</td></tr></tbody></table></figure>',
    );
    expect(md).toBe("| Library | KB |\n| --- | --- |\n| Radix | 4.2 |\n| a\\|b | 1 |\n");
  });

  it("returns an empty string for empty input", () => {
    expect(htmlToMarkdown("")).toBe("");
  });
});

describe("cleanExcerpt", () => {
  it("strips tags, decodes entities and WordPress read-more tails", () => {
    expect(cleanExcerpt("<p>Hello &amp; welcome [&hellip;]</p>")).toBe("Hello & welcome…");
    expect(
      cleanExcerpt(
        '<p>Intro text&#8230; <a class="more-link" href="x">Continue reading <span>Post</span></a></p>',
      ),
    ).toBe("Intro text…");
    expect(cleanExcerpt("", "<p>From content</p>")).toBe("From content");
    expect(cleanExcerpt(`<p>${"word ".repeat(100)}</p>`).length).toBeLessThanOrEqual(281);
  });
});

/** Trimmed from a real `public-api.wordpress.com/wp/v2/sites/<site>/posts?_embed=1` response. */
const WP_POST: WpPost = {
  id: 95209,
  date: "2026-12-02T21:56:08",
  date_gmt: "2026-12-02T21:56:08",
  modified: "2026-12-05T09:00:00",
  modified_gmt: "2026-12-05T09:00:00",
  slug: "radix-vs-react-aria-dialogs",
  link: "https://kesai.wordpress.com/2026/12/02/radix-vs-react-aria-dialogs/",
  title: { rendered: "Radix vs React&nbsp;Aria: Dialogs &#8211; What&#8217;s the Cost?" },
  content: {
    rendered:
      '<p class="wp-block-paragraph">We measured <a href="https://kesai.wordpress.com/2026/11/bundle-benchmarks/">bundle cost</a>.</p><script>alert(1)</script><h2 class="wp-block-heading">Results</h2><pre class="wp-block-code"><code>npm i @radix-ui/react-dialog</code></pre>',
  },
  excerpt: { rendered: "<p>Which dialog is lighter &amp; more accessible? [&hellip;]</p>\n" },
  categories: [206194, 1],
  tags: [42],
  jetpack_featured_media_url: "https://kesai.files.wordpress.com/2026/12/fallback.png",
  _embedded: {
    author: [
      {
        name: "Sai &amp; Co",
        avatar_urls: {
          "24": "https://secure.gravatar.com/avatar/abc?s=24&d=retro",
          "96": "https://secure.gravatar.com/avatar/abc?s=96&d=retro",
        },
      },
    ],
    "wp:featuredmedia": [
      {
        source_url: "https://kesai.files.wordpress.com/2026/12/dialogs.png",
        alt_text: "Two dialogs side by side",
        media_details: { width: 1600, height: 900 },
      },
    ],
    "wp:term": [
      [
        { id: 206194, slug: "benchmarks", name: "Benchmarks &amp; Data", taxonomy: "category" },
        { id: 1, slug: "uncategorized", name: "Uncategorized", taxonomy: "category" },
      ],
      [{ id: 42, slug: "react", name: "React", taxonomy: "post_tag" }],
    ],
  },
};

describe("post mapping", () => {
  it("maps a WordPress.com v2 post (with _embedded) to a summary", () => {
    expect(mapPostSummary(WP_POST)).toEqual({
      id: 95209,
      slug: "radix-vs-react-aria-dialogs",
      title: "Radix vs React Aria: Dialogs – What’s the Cost?",
      excerpt: "Which dialog is lighter & more accessible?…",
      publishedAt: "2026-12-02T21:56:08.000Z",
      updatedAt: "2026-12-05T09:00:00.000Z",
      readingMinutes: 1,
      author: {
        name: "Sai & Co",
        avatarUrl: "https://secure.gravatar.com/avatar/abc?s=96&d=retro",
      },
      featuredImage: {
        url: "https://kesai.files.wordpress.com/2026/12/dialogs.png",
        alt: "Two dialogs side by side",
        width: 1600,
        height: 900,
      },
      categories: [{ slug: "benchmarks", name: "Benchmarks & Data" }],
    });
  });

  it("maps the full article with sanitized HTML, Markdown and tags", () => {
    const detail = mapPostDetail(WP_POST, CMS, SITE);
    expect(detail?.contentHtml).not.toContain("<script");
    expect(detail?.contentHtml).toContain('href="https://kesai.dev/blog/bundle-benchmarks"');
    expect(detail?.contentMarkdown).toBe(
      "We measured [bundle cost](https://kesai.dev/blog/bundle-benchmarks).\n\n## Results\n\n```\nnpm i @radix-ui/react-dialog\n```\n",
    );
    expect(detail?.tags).toEqual([{ slug: "react", name: "React" }]);
  });

  it("falls back to the Jetpack image and tolerates missing embeds", () => {
    const summary = mapPostSummary({
      ...WP_POST,
      _embedded: { "wp:featuredmedia": [{ code: "rest_forbidden" }], author: [{ code: "x" }] },
    });
    expect(summary?.featuredImage).toEqual({
      url: "https://kesai.files.wordpress.com/2026/12/fallback.png",
      alt: summary?.title ?? "",
      width: null,
      height: null,
    });
    expect(summary?.author).toBeNull();
    expect(summary?.categories).toEqual([]);
  });

  it("rejects posts without an id or with a slug that cannot be routed", () => {
    expect(mapPostSummary({ ...WP_POST, id: undefined })).toBeNull();
    expect(mapPostSummary({ ...WP_POST, slug: "%e4%bd%a0%e5%a5%bd" })).toBeNull();
  });
});

describe("createWordPressClient", () => {
  function mockFetch(routes: Record<string, () => Response>) {
    const calls: string[] = [];
    const fetch = async (input: string) => {
      calls.push(input);
      for (const [prefix, respond] of Object.entries(routes)) {
        if (input.startsWith(prefix)) return respond();
      }
      return new Response("not found", { status: 404 });
    };
    return { fetch, calls };
  }
  const json = (data: unknown, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(data), {
      headers: { "content-type": "application/json", ...headers },
    });
  const API = "https://public-api.wordpress.com/wp/v2/sites/kesai.wordpress.com";

  it("lists posts with totals and categories, and caches repeat reads", async () => {
    const { fetch, calls } = mockFetch({
      [`${API}/categories`]: () =>
        json([
          { id: 206194, slug: "benchmarks", name: "Benchmarks", count: 3 },
          { id: 1, slug: "uncategorized", name: "Uncategorized", count: 9 },
          { id: 7, slug: "empty", name: "Empty", count: 0 },
        ]),
      [`${API}/posts`]: () => json([WP_POST], { "x-wp-total": "13", "x-wp-totalpages": "2" }),
    });
    const client = createWordPressClient({ cmsOrigin: CMS, siteUrl: SITE, fetch, log: () => {} });
    const index = await client?.listPosts({ page: 1 });
    expect(index?.configured).toBe(true);
    expect(index?.cmsHost).toBe("kesai.wordpress.com");
    expect(index?.total).toBe(13);
    expect(index?.totalPages).toBe(2);
    expect(index?.posts.map((p) => p.slug)).toEqual(["radix-vs-react-aria-dialogs"]);
    expect(index?.categories).toEqual([
      { id: 206194, slug: "benchmarks", name: "Benchmarks", count: 3 },
    ]);
    const postsCall = calls.find((c) => c.startsWith(`${API}/posts`)) ?? "";
    expect(postsCall).toContain("_embed=");
    expect(postsCall).toContain("per_page=12");
    const before = calls.length;
    await client?.listPosts({ page: 1 });
    expect(calls.length).toBe(before);
  });

  it("filters by category id and reports unknown categories as empty", async () => {
    const { fetch, calls } = mockFetch({
      [`${API}/categories`]: () => json([{ id: 206194, slug: "benchmarks", name: "B", count: 1 }]),
      [`${API}/posts`]: () => json([WP_POST], { "x-wp-total": "1", "x-wp-totalpages": "1" }),
    });
    const client = createWordPressClient({ cmsOrigin: CMS, siteUrl: SITE, fetch, log: () => {} });
    const filtered = await client?.listPosts({ category: "benchmarks" });
    expect(filtered?.activeCategory).toBe("benchmarks");
    expect(calls.some((c) => c.includes("categories=206194"))).toBe(true);
    const unknown = await client?.listPosts({ category: "nope" });
    expect(unknown?.posts).toEqual([]);
    expect(unknown?.unavailable).toBeUndefined();
  });

  it("degrades to an unavailable state instead of throwing when WordPress is down", async () => {
    const logs: string[] = [];
    const client = createWordPressClient({
      cmsOrigin: CMS,
      siteUrl: SITE,
      fetch: async () => {
        throw new Error("connect ECONNREFUSED");
      },
      log: (m) => logs.push(m),
    });
    const index = await client?.listPosts();
    expect(index?.posts).toEqual([]);
    expect(index?.unavailable).toBe(true);
    const detail = await client?.getPost("anything");
    expect(detail).toEqual({ configured: true, post: null, related: [], unavailable: true });
    expect(await client?.sitemapEntries()).toEqual([{ path: "/blog", lastmod: null }]);
    expect(logs.length).toBeGreaterThan(0);
    expect(logs[0]).toContain("[wordpress]");
  });

  it("treats a page past the end (HTTP 400) as empty, not unavailable", async () => {
    const { fetch } = mockFetch({
      [`${API}/categories`]: () => json([]),
      [`${API}/posts`]: () => json({ code: "rest_post_invalid_page_number" }, {}),
    });
    const client = createWordPressClient({
      cmsOrigin: CMS,
      siteUrl: SITE,
      fetch: async (input) =>
        input.includes("/posts") ? new Response("{}", { status: 400 }) : fetch(input),
      log: () => {},
    });
    const index = await client?.listPosts({ page: 99 });
    expect(index?.posts).toEqual([]);
    expect(index?.unavailable).toBeUndefined();
  });

  it("gets one post by slug with up to three related posts", async () => {
    const other = (id: number, slug: string) => ({ ...WP_POST, id, slug });
    const { fetch, calls } = mockFetch({
      [`${API}/posts?slug=`]: () => json([WP_POST]),
      [`${API}/posts?categories=`]: () => json([other(2, "same-cat")]),
      [`${API}/posts?per_page=4`]: () =>
        json([WP_POST, other(2, "same-cat"), other(3, "latest-a"), other(4, "latest-b")]),
    });
    const client = createWordPressClient({ cmsOrigin: CMS, siteUrl: SITE, fetch, log: () => {} });
    const detail = await client?.getPost("Radix-vs-React-Aria-Dialogs");
    expect(detail?.post?.slug).toBe("radix-vs-react-aria-dialogs");
    expect(detail?.related.map((r) => r.slug)).toEqual(["same-cat", "latest-a", "latest-b"]);
    expect(calls.some((c) => c.includes("exclude=95209"))).toBe(true);
    expect(await client?.getPost("bad slug!")).toEqual({
      configured: true,
      post: null,
      related: [],
    });
  });

  it("returns sitemap entries for /blog and every routable post", async () => {
    const { fetch } = mockFetch({
      [`${API}/posts`]: () =>
        json([
          { slug: "newer", modified_gmt: "2026-12-03T10:00:00", date_gmt: "2026-12-01T10:00:00" },
          { slug: "older", modified_gmt: "2026-11-01T10:00:00", date_gmt: "2026-11-01T10:00:00" },
          { slug: "%e4%bd%a0", modified_gmt: "2026-11-01T10:00:00" },
        ]),
    });
    const client = createWordPressClient({ cmsOrigin: CMS, siteUrl: SITE, fetch, log: () => {} });
    expect(await client?.sitemapEntries()).toEqual([
      { path: "/blog", lastmod: "2026-12-03T10:00:00.000Z" },
      { path: "/blog/newer", lastmod: "2026-12-03T10:00:00.000Z" },
      { path: "/blog/older", lastmod: "2026-11-01T10:00:00.000Z" },
    ]);
  });

  it("falls back to the custom domain's own wp-json when WordPress.com does not serve it", async () => {
    const { fetch, calls } = mockFetch({
      "https://public-api.wordpress.com/": () => new Response("{}", { status: 403 }),
      "https://cms.kesai.dev/wp-json/wp/v2/posts": () => json([WP_POST], { "x-wp-total": "1" }),
      "https://cms.kesai.dev/wp-json/wp/v2/categories": () => json([]),
    });
    const client = createWordPressClient({
      cmsOrigin: "https://cms.kesai.dev",
      siteUrl: SITE,
      fetch,
      log: () => {},
    });
    const index = await client?.listPosts();
    expect(index?.posts).toHaveLength(1);
    expect(calls[0]).toStartWith(
      "https://public-api.wordpress.com/wp/v2/sites/cms.kesai.dev/posts",
    );
    expect(calls.some((c) => c.startsWith("https://cms.kesai.dev/wp-json/wp/v2/posts?"))).toBe(
      true,
    );
  });

  it("returns null without a usable CMS origin", () => {
    expect(createWordPressClient({ cmsOrigin: "", siteUrl: SITE })).toBeNull();
  });
});
