// IndexNow submission, ported from Videntic's astro-landing-page (scripts/notify-indexnow.mjs and
// scripts/lib/indexnow.mjs): every submitted URL must be indexable, carry a canonical equal to
// itself, and appear in the sitemap; the key file is checked live before posting.
// Added here: only pages whose HTML changed since the last deploy are sent (hashes in .indexnow/).
//
//   node scripts/notify-indexnow.mjs check   [dist]   dry run, no network
//   node scripts/notify-indexnow.mjs submit  [dist]   needs INDEXNOW_KEY; writes .indexnow/hashes.json
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { SITE_URL } from "../site.config.ts";

const ENDPOINT = "https://api.indexnow.org/indexnow";
const action = process.argv[2] ?? "check";
const dist = path.resolve(process.argv[3] ?? "apps/site/dist");
const stateFile = path.resolve(".indexnow/hashes.json");
assert(["check", "submit"].includes(action), "Expected check or submit");

const site = new URL(SITE_URL);
const canonicalOf = (html) => [...html.matchAll(/<link[^>]+rel=["']canonical["'][^>]*>/gi)].map((m) => m[0].match(/href=["']([^"']+)["']/i)?.[1]).filter(Boolean);
const robotsOf = (html) => [...html.matchAll(/<meta[^>]+name=["']robots["'][^>]*>/gi)].map((m) => m[0].match(/content=["']([^"']+)["']/i)?.[1] ?? "");
const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
const norm = (u) => new URL(u).href.replace(/\/$/, "");

// 1. Inventory: every indexable HTML page, checked like Videntic's prepareSubmission.
const pages = {};
for (const rel of fs.readdirSync(dist, { recursive: true }).map(String)) {
  if (!rel.endsWith(".html") || rel === "404.html") continue;
  const html = fs.readFileSync(path.join(dist, rel), "utf8");
  if (robotsOf(html).some((r) => /\b(noindex|none)\b/i.test(r))) continue;
  const urlPath = "/" + rel.replace(/(^|\/)index\.html$/, "$1").replace(/\/$/, "");
  const url = norm(new URL(urlPath, site));
  const canonical = canonicalOf(html).map(norm);
  assert.deepEqual(canonical, [url], `${urlPath}: canonical mismatch (${canonical.join(", ") || "none"})`);
  pages[url] = crypto.createHash("sha256").update(html).digest("hex");
}
const urls = Object.keys(pages).sort();
assert(urls.length > 0, "No indexable pages found");

// 2. The sitemap must list exactly the indexable pages.
const index = fs.readFileSync(path.join(dist, "sitemap-index.xml"), "utf8");
const inSitemap = locs(index).flatMap((child) => locs(fs.readFileSync(path.join(dist, new URL(child).pathname.slice(1)), "utf8"))).map(norm);
const missing = urls.filter((u) => !inSitemap.includes(u));
const extra = inSitemap.filter((u) => !pages[u]);
assert(!missing.length && !extra.length, `Sitemap and inventory differ. Missing: ${missing.slice(0, 5).join(", ")} Extra: ${extra.slice(0, 5).join(", ")}`);

// 3. Changed since last deploy.
const previous = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : {};
const changed = urls.filter((u) => previous[u] !== pages[u]);

if (action === "check") {
  console.log(`IndexNow dry check passed: ${urls.length} indexable URLs, all canonical and in the sitemap; ${changed.length} changed since the last recorded deploy. No network requests sent.`);
  process.exit(0);
}

const key = process.env.INDEXNOW_KEY;
if (!key) {
  console.log("INDEXNOW_KEY not set: submission skipped.");
  process.exit(0);
}
assert.match(key, /^[a-zA-Z0-9-]{8,128}$/, "Invalid IndexNow key");
const keyLocation = new URL(`/${key}.txt`, site).href;
const keyRes = await fetch(keyLocation, { redirect: "error", signal: AbortSignal.timeout(30_000) });
assert.equal((await keyRes.text()).trim(), key, `Key file at ${keyLocation} does not match`);

let ok = true;
for (let i = 0; i < changed.length; i += 10_000) {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: site.host, key, keyLocation, urlList: changed.slice(i, i + 10_000) }),
    signal: AbortSignal.timeout(30_000),
  });
  console.log(`IndexNow: ${changed.slice(i, i + 10_000).length} URLs, HTTP ${res.status}. This is a submission receipt, not proof of indexing.`);
  if (res.status >= 400 && res.status !== 429) ok = false;
}
if (ok) {
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  fs.writeFileSync(stateFile, JSON.stringify(pages));
}
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\nIndexNow: ${changed.length} of ${urls.length} URLs submitted.\n`);
process.exitCode = ok ? 0 : 1;
