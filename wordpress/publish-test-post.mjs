#!/usr/bin/env node
// Spec 08.7 (WordPress half): publish a 4th post through the REST API with Basic auth
// and an application password, the same path Videntic uses. Idempotent: an existing
// post with this slug is updated instead of duplicated.
//   node wordpress/publish-test-post.mjs
// Uses WP_VIDENTIC_USER / WP_VIDENTIC_APP_PASSWORD from .env (written by setup.sh).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const { WP_API_URL, SITE_NAME } = await import(path.join(ROOT, "site.config.ts"));

const env = Object.fromEntries(
  fs.readFileSync(path.join(ROOT, ".env"), "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const user = process.env.WP_VIDENTIC_USER ?? env.WP_VIDENTIC_USER;
const pass = process.env.WP_VIDENTIC_APP_PASSWORD ?? env.WP_VIDENTIC_APP_PASSWORD;
if (!user || !pass) throw new Error("WP_VIDENTIC_USER / WP_VIDENTIC_APP_PASSWORD missing; run ./wordpress/setup.sh");

const api = WP_API_URL.replace(/\/+$/, "") + "/wp-json/wp/v2";
const auth = "Basic " + Buffer.from(`${user}:${pass}`).toString("base64");

async function wp(method, route, body, headers = {}) {
  const res = await fetch(api + route, {
    method,
    headers: { Authorization: auth, ...(body && !(body instanceof Uint8Array) ? { "Content-Type": "application/json" } : {}), ...headers },
    body: body instanceof Uint8Array ? body : body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${route} → HTTP ${res.status}: ${JSON.stringify(json).slice(0, 300)}`);
  return json;
}

const slug = "copy-paste-or-npm-install-how-component-libraries-ship";
const title = "Copy and paste or npm install? How component libraries ship code";
const content = `
<p>There are two ways a React component library can get into your project, and they lead to very different maintenance stories. ${SITE_NAME} labels every preview with how it ships, because it changes what "adopting a library" actually means.</p>

<h2>npm packages: you depend on it</h2>
<p>MUI, Mantine, Chakra and Ant Design ship as packages. You run <code>npm install</code>, import a component and configure it through props and a theme. Updates arrive with a version bump, along with fixes you did not have to write and changes you did not ask for. You cannot easily change how a component works inside; you can only use what its API exposes.</p>

<h2>Registries: you own it</h2>
<p>shadcn/ui popularised a different model. A registry is a JSON index of components; the shadcn CLI copies a component's source files into your repository and installs only the packages it needs. From then on the code is yours. You can change anything, and nothing changes unless you change it, which also means fixes do not arrive by themselves.</p>

<h2>What to look at before choosing</h2>
<ul>
  <li><strong>Files added.</strong> A registry component can be one file or forty. More files means more code you now maintain.</li>
  <li><strong>Packages added.</strong> Copy-paste does not mean dependency-free. Many components still pull in a primitive library, a date engine or an animation library.</li>
  <li><strong>Setup.</strong> Both models often need a provider, a stylesheet or theme variables. Check that the library documents it.</li>
  <li><strong>Size.</strong> Compare the extra gzipped code per component, not the size of the whole demo page.</li>
</ul>
<p>Every preview on ${SITE_NAME} shows these facts measured from a real build, so you can compare like for like.</p>
`.trim();

// Featured image: upload through /media like any REST client.
const imageFile = path.join(HERE, "seed/images/copy-paste-or-npm.png");
const existingMedia = await wp("GET", `/media?search=copy-paste-or-npm&per_page=1`);
const media = existingMedia[0] ?? (await wp("POST", "/media", new Uint8Array(fs.readFileSync(imageFile)), { "Content-Type": "image/png", "Content-Disposition": 'attachment; filename="copy-paste-or-npm.png"' }));
if (!existingMedia[0]) await wp("POST", `/media/${media.id}`, { alt_text: `${SITE_NAME} card: copy and paste or npm install?` });

const cats = await wp("GET", `/categories?slug=guides`);
const categories = cats.length ? [cats[0].id] : [];

const body = {
  slug,
  title,
  status: "publish",
  content,
  excerpt: "Some libraries ship as npm packages you depend on, others as registry code you copy and own. Here is what that changes and what to check before you pick one.",
  featured_media: media.id,
  ...(categories.length ? { categories } : {}),
  meta: {
    // What Videntic's Content Studio writes: its own SEO fields, the Yoast fields and Article JSON-LD.
    _videntic_seo_title: "Copy and paste or npm install? How component libraries ship code to your project",
    _videntic_meta_description: "npm packages or copy-paste registries: how each model changes updates, ownership, files and bundle size, and what to check before you adopt a library.",
    _yoast_wpseo_title: title,
    _yoast_wpseo_metadesc: "npm packages or copy-paste registries: what each model means for updates, ownership and bundle size.",
    _videntic_schema_json: JSON.stringify({ "@context": "https://schema.org", "@type": "Article", headline: title, url: `${WP_API_URL}/blog/${slug}/`, author: { "@type": "Organization", name: SITE_NAME } }),
  },
};

const existing = await wp("GET", `/posts?slug=${slug}&status=publish,draft&context=edit`);
const post = existing[0] ? await wp("POST", `/posts/${existing[0].id}`, body) : await wp("POST", "/posts", body);
console.log(JSON.stringify({ action: existing[0] ? "updated" : "created", id: post.id, slug: post.slug, status: post.status, link: post.link, meta: Object.keys(post.meta).filter((k) => post.meta[k]) }, null, 2));
