// Part 09 acceptance over the built site (apps/site/dist):
// - every sitemap URL exists, has one canonical equal to itself, a title (≤60), a description (≤155)
//   and at least one JSON-LD block that parses and has @context + @type (plus per-type required fields)
// - no noindex page, /_kit or /shortlist in the sitemap
// - llms.txt lists every compare page with at least 3 facts
// - every internal link in the built HTML resolves (no broken internal links)
import fs from "node:fs";
import path from "node:path";

const dist = path.resolve(process.argv[2] ?? "apps/site/dist");
const problems = [];
const fail = (msg) => problems.push(msg);
const read = (rel) => fs.readFileSync(path.join(dist, rel), "utf8");
const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

const fileFor = (urlPath) => {
  const clean = decodeURIComponent(urlPath).replace(/\/$/, "");
  for (const candidate of [`${clean}/index.html`, `${clean}.html`, clean]) {
    const f = path.join(dist, candidate);
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return candidate;
  }
  return null;
};

const REQUIRED = {
  WebSite: ["name", "url"],
  BreadcrumbList: ["itemListElement"],
  ItemList: ["itemListElement"],
  SoftwareSourceCode: ["name"],
  CollectionPage: ["name", "url"],
  BlogPosting: ["headline", "datePublished"],
  FAQPage: ["mainEntity"],
  Article: [],
};

// 1. Sitemap pages
const sitemapUrls = locs(read("sitemap-index.xml")).flatMap((u) => locs(read(new URL(u).pathname.slice(1))));
const titles = new Map();
for (const url of sitemapUrls) {
  const { pathname } = new URL(url);
  if (/^\/(_kit|shortlist)/.test(pathname)) fail(`${pathname}: must not be in the sitemap`);
  const file = fileFor(pathname);
  if (!file) {
    fail(`${pathname}: in sitemap but not built (would 404)`);
    continue;
  }
  const html = read(file);
  if (/<meta[^>]+name="robots"[^>]+noindex/i.test(html)) fail(`${pathname}: noindex page in sitemap`);
  const canon = [...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map((m) => m[1]);
  if (canon.length !== 1 || canon[0] !== url) fail(`${pathname}: canonical ${canon.join(",") || "missing"} ≠ ${url}`);
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1]?.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  if (!title) fail(`${pathname}: no title`);
  else if (title.length > 60) fail(`${pathname}: title ${title.length} chars`);
  else titles.set(title, [...(titles.get(title) ?? []), pathname]);
  const desc = html.match(/<meta name="description" content="([^"]*)"/)?.[1];
  if (!desc) fail(`${pathname}: no description`);
  else if (desc.replace(/&amp;/g, "&").length > 155) fail(`${pathname}: description ${desc.length} chars`);
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  if (!blocks.length) fail(`${pathname}: no JSON-LD`);
  for (const b of blocks) {
    let data;
    try {
      data = JSON.parse(b);
    } catch {
      fail(`${pathname}: JSON-LD does not parse`);
      continue;
    }
    for (const node of [data].flat()) {
      if (!node["@context"] || !node["@type"]) fail(`${pathname}: JSON-LD missing @context/@type`);
      for (const key of REQUIRED[node["@type"]] ?? []) if (node[key] === undefined) fail(`${pathname}: ${node["@type"]} missing ${key}`);
    }
  }
}
for (const [t, pages] of titles) if (pages.length > 1) fail(`duplicate title "${t}" on ${pages.slice(0, 3).join(", ")}${pages.length > 3 ? ` +${pages.length - 3}` : ""}`);

// 2. llms.txt covers every compare page with ≥3 facts
const llms = read("llms.txt");
const comparePages = fs.readdirSync(path.join(dist, "compare"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
for (const type of comparePages) {
  const section = llms.split(/\n### /).find((s) => s.includes(`/compare/${type})`));
  if (!section) fail(`llms.txt: compare/${type} missing`);
  else if ((section.match(/^- /gm) ?? []).length < 3) fail(`llms.txt: compare/${type} has fewer than 3 facts`);
}

// 3. Internal links
let linkCount = 0;
const broken = new Map();
for (const rel of fs.readdirSync(dist, { recursive: true }).map(String).filter((f) => f.endsWith(".html"))) {
  const html = read(rel).replace(/<script[\s\S]*?<\/script>/g, "");
  for (const m of html.matchAll(/<a\b[^>]*\shref="(\/[^"#?]*)/g)) {
    linkCount++;
    const target = m[1];
    if (target === "/" || fileFor(target)) continue;
    broken.set(target, [...(broken.get(target) ?? []), "/" + rel.replace(/index\.html$/, "")]);
  }
}
for (const [target, from] of broken) fail(`broken link ${target} (from ${from.slice(0, 2).join(", ")}${from.length > 2 ? ` +${from.length - 2}` : ""})`);

console.log(`${sitemapUrls.length} sitemap URLs, ${comparePages.length} compare pages, ${linkCount} internal links checked`);
if (problems.length) {
  console.log(`${problems.length} problem(s):`);
  for (const p of problems.slice(0, 60)) console.log(`  - ${p}`);
  process.exitCode = 1;
} else console.log("SEO checks passed");
