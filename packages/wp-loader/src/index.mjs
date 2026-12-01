// Astro Content Layer loader for the headless WordPress blog (spec 08.5).
//
//   // apps/site/src/content.config.ts
//   import { defineCollection } from "astro:content";
//   import { wordpressLoader } from "wp-loader";
//   import { SITE_URL, SITE_NAME, WP_API_URL } from "../../../site.config";
//   const blog = defineCollection({
//     loader: wordpressLoader({
//       apiUrl: WP_API_URL,
//       user: process.env.WP_READ_USER,
//       appPassword: process.env.WP_READ_APP_PASSWORD,
//       siteUrl: SITE_URL,
//       siteName: SITE_NAME,
//       imageDir: new URL("../src/assets/blog/", import.meta.url).pathname,
//     }),
//   });
import fs from "node:fs/promises";
import path from "node:path";
import { mapPost } from "./map.mjs";

export * from "./map.mjs";

const UA = "wp-loader";

function authHeader(user, appPassword) {
  if (!user || !appPassword) return {};
  return { Authorization: "Basic " + Buffer.from(`${user}:${String(appPassword).replace(/\s+/g, "")}`).toString("base64") };
}

/**
 * Every published post from /wp-json/wp/v2/posts?_embed, following X-WP-TotalPages.
 * With credentials the request uses context=edit so protected SEO meta and raw fields come back.
 */
export async function fetchPosts({ apiUrl, user, appPassword, perPage = 50, fetch: fetchImpl = globalThis.fetch, logger } = {}) {
  if (!apiUrl) throw new Error("wp-loader: apiUrl is required");
  const base = apiUrl.replace(/\/+$/, "");
  const edit = Boolean(user && appPassword);
  const headers = { Accept: "application/json", "User-Agent": UA, ...authHeader(user, appPassword) };
  if (!edit) logger?.warn?.("wp-loader: no WP_READ_USER/WP_READ_APP_PASSWORD; reading public fields only (protected SEO meta may be missing)");

  const posts = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const url = new URL(base + "/wp-json/wp/v2/posts");
    url.searchParams.set("_embed", "author,wp:featuredmedia,wp:term");
    url.searchParams.set("status", "publish");
    url.searchParams.set("per_page", String(perPage));
    url.searchParams.set("page", String(page));
    url.searchParams.set("orderby", "date");
    url.searchParams.set("order", "desc");
    if (edit) url.searchParams.set("context", "edit");
    const res = await fetchImpl(url, { headers });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`wp-loader: GET ${url.pathname}?page=${page} → HTTP ${res.status} ${body.slice(0, 200)}`);
    }
    pages = Number(res.headers.get("x-wp-totalpages") ?? 1) || 1;
    posts.push(...(await res.json()));
  }
  return posts;
}

/**
 * Download a featured image into `imageDir` (once; existing files are reused).
 * Returns the file name inside imageDir, or null if the download failed.
 */
export async function downloadImage(src, { imageDir, slug, fetch: fetchImpl = globalThis.fetch, headers = {}, logger } = {}) {
  if (!src || !imageDir) return null;
  const ext = (path.extname(new URL(src).pathname) || ".jpg").toLowerCase().replace(/[^.a-z0-9]/g, "");
  const base = path.basename(new URL(src).pathname, path.extname(new URL(src).pathname)).replace(/[^a-zA-Z0-9_-]+/g, "-");
  const file = `${slug}--${base}${ext}`.slice(0, 180);
  const target = path.join(imageDir, file);
  try {
    await fs.access(target);
    return file;
  } catch {
    // not downloaded yet
  }
  try {
    const res = await fetchImpl(src, { headers: { "User-Agent": UA, ...headers } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await fs.mkdir(imageDir, { recursive: true });
    const tmp = target + ".part";
    await fs.writeFile(tmp, Buffer.from(await res.arrayBuffer()));
    await fs.rename(tmp, target);
    return file;
  } catch (err) {
    logger?.warn?.(`wp-loader: featured image for ${slug} not downloaded (${err.message})`);
    return null;
  }
}

/** Fetch, map and (optionally) download featured images. Used by the loader and by scripts/tests. */
export async function loadPosts(options = {}) {
  const { imageDir, apiUrl, siteUrl, siteName, logger } = options;
  const raw = await fetchPosts(options);
  const out = [];
  for (const post of raw) {
    const data = mapPost(post, { siteUrl, apiUrl, siteName });
    if (data.featuredImage && imageDir) {
      data.featuredImage.file = await downloadImage(data.featuredImage.src, { imageDir, slug: data.slug, fetch: options.fetch, logger });
      data.featuredImage.path = data.featuredImage.file ? path.join(imageDir, data.featuredImage.file) : null;
    }
    out.push(data);
  }
  return out;
}

/**
 * Astro Content Layer loader. Entries are keyed by slug; `rendered.html` is the
 * sanitised post body. Give the collection a schema in the site if you want typing.
 */
export function wordpressLoader(options = {}) {
  return {
    name: "wordpress-loader",
    async load({ store, logger, parseData, generateDigest, meta }) {
      const posts = await loadPosts({ ...options, logger });
      store.clear();
      for (const post of posts) {
        const { contentHtml, ...rest } = post;
        const data = parseData ? await parseData({ id: post.slug, data: rest }) : rest;
        store.set({
          id: post.slug,
          data,
          digest: generateDigest ? generateDigest({ ...rest, contentHtml }) : undefined,
          rendered: { html: contentHtml },
        });
      }
      meta?.set?.("lastLoaded", new Date().toISOString());
      logger?.info?.(`wp-loader: ${posts.length} posts from ${options.apiUrl}`);
    },
  };
}
