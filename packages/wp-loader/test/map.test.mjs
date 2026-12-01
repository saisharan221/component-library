import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { mapPost, mapTitle, mapDescription, sanitizeHeadTags, serializeJsonLd, mapJsonLd, sanitizeContent, capText, wordpressLoader } from "../src/index.mjs";

const SITE = "https://comparecomponents.example";
const CMS = "https://cms.comparecomponents.example";

const post = (over = {}) => ({
  id: 7,
  slug: "date-pickers",
  date: "2026-11-29T09:00:00",
  date_gmt: "2026-11-29T09:00:00",
  modified_gmt: "2026-11-30T10:00:00",
  link: `${CMS}/blog/date-pickers/`,
  title: { raw: "Date pickers &amp; friends", rendered: "Date pickers &amp; friends" },
  excerpt: { rendered: "<p>The excerpt &#8211; with <em>markup</em> [&hellip;]</p>\n" },
  content: { rendered: "<p>Hello</p>" },
  meta: {},
  yoast_head: `<meta name="robots" content="noindex, nofollow"><link rel="canonical" href="${CMS}/blog/date-pickers/">`,
  yoast_head_json: { robots: { index: "noindex" }, canonical: `${CMS}/blog/date-pickers/` },
  ...over,
});

test("title is capped at 60 characters on a word boundary", () => {
  const long = "A very long Videntic title that goes well beyond the sixty character limit for titles";
  const t = mapTitle(post({ meta: { _videntic_seo_title: long } }));
  assert.ok(t.length <= 60, `${t.length}: ${t}`);
  assert.equal(t, "A very long Videntic title that goes well beyond the sixty");
  assert.equal(capText("x".repeat(80), 60).length, 60);
});

test("title prefers Videntic, then Yoast (vars resolved), then the post title", () => {
  assert.equal(mapTitle(post({ meta: { _videntic_seo_title: "Videntic", _yoast_wpseo_title: "Yoast" } })), "Videntic");
  assert.equal(mapTitle(post({ meta: { _videntic_seo_title: " ", _yoast_wpseo_title: "Yoast %%sep%% %%sitename%%" } }), { siteName: "Site" }), "Yoast - Site");
  assert.equal(mapTitle(post({ meta: { _yoast_wpseo_title: "%%title%% %%page%% %%sep%%" } })), "Date pickers & friends");
  assert.equal(mapTitle(post()), "Date pickers & friends");
});

test("description falls back Videntic → Yoast → excerpt", () => {
  assert.equal(mapDescription(post({ meta: { _videntic_meta_description: "V desc", _yoast_wpseo_metadesc: "Y desc" } })), "V desc");
  assert.equal(mapDescription(post({ meta: { _videntic_meta_description: "", _yoast_wpseo_metadesc: "Y desc" } })), "Y desc");
  assert.equal(mapDescription(post({ meta: { _videntic_meta_description: "", _yoast_wpseo_metadesc: "" } })), "The excerpt – with markup");
  assert.ok(mapDescription(post({ meta: { _yoast_wpseo_metadesc: "word ".repeat(60) } })).length <= 160);
});

test("_videntic_head_html keeps only <link>/<meta> and removes any canonical", () => {
  const html = [
    `<link rel="canonical" href="${CMS}/blog/x/">`,
    `<link rel="Canonical alternate" href="${CMS}/blog/y/">`,
    `<link rel="alternate" hreflang="sv" href="${SITE}/sv/blog/x/">`,
    `<meta property="og:type" content="article">`,
    `<meta property="og:url" content="${CMS}/blog/x/">`,
    `<meta name="robots" content="noindex">`,
    `<meta name="googlebot" content="noindex">`,
    `<meta name="twitter:card" content="summary" onload="alert(1)">`,
    `<script>alert("x")</script>`,
    `<style>body{display:none}</style>`,
    `<title>Nope</title>`,
    `stray text <b>bold</b>`,
    `<div><meta name="description" content="nested &quot;quoted&quot;"></div>`,
  ].join("\n");
  const tags = sanitizeHeadTags(html);
  assert.deepEqual(tags, [
    { tag: "link", attrs: { rel: "alternate", hreflang: "sv", href: `${SITE}/sv/blog/x/` } },
    { tag: "meta", attrs: { property: "og:type", content: "article" } },
    { tag: "meta", attrs: { name: "twitter:card", content: "summary" } },
    { tag: "meta", attrs: { name: "description", content: 'nested "quoted"' } },
  ]);
  const out = mapPost(post({ meta: { _videntic_head_html: html } }), { siteUrl: SITE, apiUrl: CMS }).headHtml;
  assert.doesNotMatch(out, /canonical|robots|<script|<style|<title|alert|stray|onload|Nope/i);
  assert.match(out, /<meta name="description" content="nested &quot;quoted&quot;">/);
  assert.deepEqual(sanitizeHeadTags(`<link rel="stylesheet" href="javascript:alert(1)">`), []);
});

test("WordPress robots and canonical are never used", () => {
  const data = mapPost(post({ meta: { _videntic_head_html: `<link rel="canonical" href="${CMS}/blog/date-pickers/">` } }), { siteUrl: SITE, apiUrl: CMS });
  assert.equal(data.canonical, `${SITE}/blog/date-pickers/`);
  assert.equal("robots" in data, false);
  const json = JSON.stringify(data);
  assert.doesNotMatch(json, /noindex|nofollow/);
  assert.doesNotMatch(json, /cms\.comparecomponents\.example\/blog\/date-pickers/);
  // no siteUrl → no canonical at all (never fall back to WordPress's)
  assert.equal(mapPost(post(), {}).canonical, undefined);
});

test("JSON-LD is escaped so </script> cannot break out", () => {
  const evil = { "@type": "Article", headline: "</script><script>alert(1)</script> & <!-- \u2028" };
  const s = serializeJsonLd(evil);
  assert.doesNotMatch(s, /<|>/);
  assert.doesNotMatch(s, /<\/script/i);
  assert.ok(!s.includes("\u2028"));
  assert.deepEqual(JSON.parse(s), evil);
  const data = mapPost(post({ meta: { _videntic_json_ld: JSON.stringify(evil) } }));
  assert.equal(data.jsonLdScript, s);
  const page = `<script type="application/ld+json">${data.jsonLdScript}</script>`;
  assert.equal(page.match(/<\/script>/gi).length, 1);
});

test("JSON-LD: _videntic_json_ld, else _videntic_schema_json; invalid or scalar JSON is dropped; CMS URLs rewritten", () => {
  assert.deepEqual(mapJsonLd(post({ meta: { _videntic_json_ld: "", _videntic_schema_json: '{"@type":"Article"}' } })), { "@type": "Article" });
  assert.equal(mapJsonLd(post({ meta: { _videntic_json_ld: "{not json" } })), null);
  assert.equal(mapJsonLd(post({ meta: { _videntic_json_ld: '"just a string"' } })), null);
  assert.deepEqual(mapJsonLd(post({ meta: { _videntic_json_ld: JSON.stringify({ url: `${CMS}/blog/x/` }) } }), { cmsOrigin: CMS, siteOrigin: SITE }), { url: `${SITE}/blog/x/` });
});

test("content is sanitised and CMS blog links point at the site", () => {
  const html = sanitizeContent(`<p onclick="x()">Hi <a href="${CMS}/blog/other/" target="_blank">other</a></p><script>bad()</script><iframe src="https://evil"></iframe><img src="javascript:alert(1)"><a href="javascript:alert(1)">x</a>`, { cmsOrigin: CMS, siteOrigin: SITE });
  assert.doesNotMatch(html, /onclick|script|iframe|javascript:/);
  assert.match(html, new RegExp(`href="${SITE}/blog/other/"`));
  assert.match(html, /rel="noopener noreferrer"/);
});

test("loader stores entries by slug and downloads featured images into the given folder", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "wp-loader-"));
  const media = { source_url: `${CMS}/wp-content/uploads/2026/11/card.png`, alt_text: "Card", media_details: { width: 1200, height: 630 } };
  const pages = [[post({ _embedded: { "wp:featuredmedia": [media], author: [{ name: "Admin" }], "wp:term": [[{ id: 3, taxonomy: "category", name: "Comparisons", slug: "comparisons" }]] } })], [post({ id: 8, slug: "second" })]];
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url: String(url), auth: init?.headers?.Authorization });
    if (String(url).endsWith(".png")) return new Response(new Uint8Array([137, 80, 78, 71]));
    const page = Number(new URL(url).searchParams.get("page"));
    return new Response(JSON.stringify(pages[page - 1]), { headers: { "x-wp-totalpages": "2" } });
  };
  const entries = new Map();
  const loader = wordpressLoader({ apiUrl: CMS, user: "site-reader", appPassword: "abcd efgh", siteUrl: SITE, imageDir: dir, fetch: fakeFetch });
  await loader.load({ store: { clear: () => entries.clear(), set: (e) => entries.set(e.id, e) }, logger: console, generateDigest: (x) => JSON.stringify(x).length.toString() });
  assert.deepEqual([...entries.keys()], ["date-pickers", "second"]);
  const first = entries.get("date-pickers");
  assert.equal(first.rendered.html, "<p>Hello</p>");
  assert.equal(first.data.featuredImage.file, "date-pickers--card.png");
  assert.equal((await fs.readFile(path.join(dir, "date-pickers--card.png"))).length, 4);
  assert.deepEqual(first.data.categories, [{ id: 3, name: "Comparisons", slug: "comparisons" }]);
  const api = calls.filter((c) => c.url.includes("/wp-json/"));
  assert.equal(api.length, 2);
  assert.ok(api.every((c) => c.url.includes("context=edit") && c.auth === "Basic " + Buffer.from("site-reader:abcdefgh").toString("base64")));
});
