#!/usr/bin/env node
// Run the loader against the local WordPress and print what the site would render.
//   node packages/wp-loader/scripts/live-check.mjs [imageDir]
// Reads WP_READ_USER / WP_READ_APP_PASSWORD from the repo-root .env, URLs from site.config.ts.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { wordpressLoader } from "../src/index.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const { WP_API_URL, SITE_URL, SITE_NAME } = await import(path.join(ROOT, "site.config.ts"));
const envFile = path.join(ROOT, ".env");
const env = fs.existsSync(envFile)
  ? Object.fromEntries(fs.readFileSync(envFile, "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]))
  : {};
const imageDir = path.resolve(process.argv[2] ?? fs.mkdtempSync(path.join(os.tmpdir(), "wp-images-")));

const entries = [];
const loader = wordpressLoader({
  apiUrl: WP_API_URL,
  user: process.env.WP_READ_USER ?? env.WP_READ_USER,
  appPassword: process.env.WP_READ_APP_PASSWORD ?? env.WP_READ_APP_PASSWORD,
  siteUrl: SITE_URL,
  siteName: SITE_NAME,
  imageDir,
});
await loader.load({ store: { clear() {}, set: (e) => entries.push(e) }, logger: console, generateDigest: () => "" });

for (const { id, data, rendered } of entries) {
  console.log(`\n# ${id}`);
  console.log(`title (${data.title.length}): ${data.title}`);
  console.log(`description (${data.description.length}): ${data.description}`);
  console.log(`canonical: ${data.canonical}`);
  console.log(`categories: ${data.categories.map((c) => c.name).join(", ")}`);
  console.log(`image: ${data.featuredImage?.file ?? "none"} (${data.featuredImage?.alt ?? ""})`);
  console.log(`head: ${data.headHtml.replace(/\n/g, " | ") || "(none)"}`);
  console.log(`jsonLd: ${data.jsonLdScript ?? "(none)"}`);
  console.log(`content: ${rendered.html.length} chars`);
}
console.log(`\n${entries.length} posts; images in ${imageDir}`);
