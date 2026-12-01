// Blog posts from the headless WordPress (Part 08), loaded once per build through wp-loader.
// WordPress being down must never break the site build: we log and render an empty blog.
import fs from "node:fs";
import path from "node:path";
import { loadPosts, type BlogPost } from "wp-loader";
import { SITE_NAME, SITE_URL, WP_API_URL } from "../../../../site.config.ts";

function root() {
  let dir = process.cwd();
  while (!fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) dir = path.dirname(dir);
  return dir;
}
/** Read a key from the environment, falling back to the repo root .env (gitignored, local dev). */
function env(key: string) {
  if (process.env[key]) return process.env[key];
  const file = path.join(root(), ".env");
  if (!fs.existsSync(file)) return undefined;
  const line = fs.readFileSync(file, "utf8").split("\n").find((l) => l.startsWith(`${key}=`));
  return line?.slice(key.length + 1).trim() || undefined;
}

let cache: Promise<BlogPost[]> | null = null;
export function posts(): Promise<BlogPost[]> {
  // Media is a build artifact: start clean so a replaced featured image is never served stale.
  if (!cache) fs.rmSync(path.join(root(), "apps/site/public/blog/media"), { recursive: true, force: true });
  cache ??= loadPosts({
    apiUrl: WP_API_URL,
    user: env("WP_READ_USER"),
    appPassword: env("WP_READ_APP_PASSWORD"),
    siteUrl: SITE_URL,
    siteName: SITE_NAME,
    imageDir: path.join(root(), "apps/site/public/blog/media"),
  })
    .then((list) => list.sort((a, b) => b.date.localeCompare(a.date)))
    .catch((error) => {
      console.warn(`[blog] WordPress unavailable at ${WP_API_URL}: ${error.message}. Building without posts.`);
      return [];
    });
  return cache;
}

/** Account names that aren't a byline (the local install's admin user). */
export const byline = (p: BlogPost) => (p.author && !/^(admin|administrator|wordpress)$/i.test(p.author) ? p.author : null);
export const imageUrl = (p: BlogPost) => (p.featuredImage?.file ? `/blog/media/${p.featuredImage.file}` : null);
export const readingMinutes = (html: string) => Math.max(1, Math.round(html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length / 220));
export const formatDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
