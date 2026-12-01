/** Content-type and caching rules shared by `serve.mjs` and the R2 upload. */
import path from "node:path";

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

export const IMMUTABLE_CACHE = "public, max-age=31536000, immutable";
export const SHORT_CACHE = "public, max-age=300";

/** Vite's content-hashed build output: `assets/<name>-<hash>.<ext>`. */
const HASHED_ASSET = /(^|\/)assets\/(?:[^/]+\/)*[^/]+[.-][A-Za-z0-9_-]{8,}\.[a-z0-9]+$/;

export function contentTypeFor(file: string): string {
  return CONTENT_TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream";
}

/** True for content-hashed build assets, which never change under the same key. */
export function isHashedAsset(key: string): boolean {
  return HASHED_ASSET.test(key.replaceAll("\\", "/"));
}

/**
 * Hashed assets are immutable for a year. Everything else (`manifest.json`, preview `.html`
 * pages, thumbnails and JSON sidecars that are rewritten in place on rebuild) gets 5 minutes.
 */
export function cacheControlFor(key: string): string {
  return isHashedAsset(key) ? IMMUTABLE_CACHE : SHORT_CACHE;
}
