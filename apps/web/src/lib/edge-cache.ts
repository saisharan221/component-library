/**
 * Build-versioned Cloudflare Edge Cache (`caches.default`) helper for public anonymous responses.
 *
 * Cloudflare Workers Custom Domains (`custom_domain: true`) do NOT automatically cache Worker
 * responses from `Cache-Control: s-maxage=...` alone; using `caches.default` serves repeat
 * crawler/visitor requests directly from Cloudflare's edge with 0 Hyperdrive DB queries.
 *
 * Every deploy bakes a unique `buildId` into the cache key URL so new deploys never serve stale
 * HTML referencing removed hashed `/assets/*` files.
 */
import { cacheControlForPath, PUBLIC_CACHE_CONTROL, prefersMarkdown } from "./http-policy.ts";

/** Edge cache TTL in seconds for public SSR HTML/Markdown pages (deploys roll buildId + purge). */
export const EDGE_HTML_TTL_SECONDS = 21_600; // 6 hours
/** Edge cache TTL in seconds for feed/crawl documents (`/sitemap.xml`, `/llms.txt`, `/blog/rss.xml`). */
export const EDGE_FEED_TTL_SECONDS = 43_200; // 12 hours
/** Edge cache TTL in seconds for non-empty `/api/search?q=...` responses. */
export const EDGE_SEARCH_TTL_SECONDS = 300; // 5 minutes

const FEED_PATHS = new Set(["/sitemap.xml", "/llms.txt", "/blog/rss.xml"]);
const SEARCH_API_PATH = "/api/search";

/** Minimal Cache API interface so unit tests can mock `caches.default` cleanly. */
export interface EdgeCacheStore {
  match(request: Request | string): Promise<Response | undefined>;
  put(request: Request | string, response: Response): Promise<void>;
}

export function resolveEdgeCacheStore(): EdgeCacheStore | null {
  try {
    const c = (globalThis as { caches?: { default?: EdgeCacheStore } }).caches?.default;
    return c && typeof c.match === "function" && typeof c.put === "function" ? c : null;
  } catch {
    return null;
  }
}

export function isRequestEdgeCacheable(request: Request, pathname: string): boolean {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  if (request.headers.has("authorization")) return false;
  const cookie = request.headers.get("cookie");
  if (cookie?.includes("__session=")) return false;
  if (cacheControlForPath(pathname) === PUBLIC_CACHE_CONTROL) return true;
  if (pathname === SEARCH_API_PATH) {
    try {
      const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
      return q.length > 0;
    } catch {
      return false;
    }
  }
  return false;
}

const CLERK_COOKIE_RE = /(?:^|;\s*)(?:__session|__client_uat|__clerk|__refresh_)/;
const CLERK_QUERY_RE = /(?:^|[?&])__clerk_/;

/**
 * True when an incoming request is a purely anonymous read to a public cacheable route with no
 * Clerk session cookies, handshake query params, or Authorization header. Skipping
 * `clerkMiddleware()` on these requests avoids redundant Clerk backend auth CPU work on bots and
 * signed-out SSR renders while `<ClerkProvider>` still hydrates normally on the client.
 */
export function shouldSkipClerkMiddleware(request: Request, pathname: string): boolean {
  if (!isRequestEdgeCacheable(request, pathname)) return false;
  const cookie = request.headers.get("cookie");
  if (cookie && CLERK_COOKIE_RE.test(cookie)) return false;
  if (CLERK_QUERY_RE.test(request.url)) return false;
  return true;
}

export function edgeCacheTtlSeconds(pathname: string): number {
  if (FEED_PATHS.has(pathname)) return EDGE_FEED_TTL_SECONDS;
  if (pathname === SEARCH_API_PATH) return EDGE_SEARCH_TTL_SECONDS;
  return EDGE_HTML_TTL_SECONDS;
}

/**
 * Build a canonical, build-versioned Request key on the same origin as the incoming request.
 * Cloudflare's `caches.default` requires the cache key URL host to belong to the Worker's zone.
 */
export function buildEdgeCacheKey(request: Request, pathname: string, buildId: string): Request {
  const incoming = new URL(request.url);
  const fmt = prefersMarkdown(request.headers.get("accept")) ? "md" : "html";
  const sorted = new URLSearchParams(incoming.searchParams);
  sorted.sort();
  const qs = sorted.toString();
  const safePath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const keyUrl = new URL(
    `/__edge_cache/${encodeURIComponent(buildId)}/${fmt}${safePath}${qs ? `?${qs}` : ""}`,
    incoming.origin,
  );
  // Always use GET for the cache key so HEAD and GET share one cached entry.
  return new Request(keyUrl.toString(), { method: "GET" });
}

export function isResponseEdgeCacheable(response: Response): boolean {
  if (response.status !== 200) return false;
  if (response.headers.has("set-cookie")) return false;
  if (response.headers.get("x-clerk-auth-status") === "signed-in") return false;
  const cc = response.headers.get("cache-control") ?? "";
  if (/\b(no-store|private)\b/i.test(cc)) return false;
  return true;
}

export async function matchEdgeCache(
  store: EdgeCacheStore | null,
  key: Request,
  method: string,
): Promise<Response | null> {
  if (!store) return null;
  try {
    const hit = await store.match(key);
    if (!hit) return null;
    const headers = new Headers(hit.headers);
    // Restore the browser-facing revalidation policy (the cached copy carries the longer edge max-age).
    headers.set("cache-control", PUBLIC_CACHE_CONTROL);
    headers.set("x-edge-cache", "HIT");
    return new Response(method === "HEAD" ? null : hit.body, {
      status: hit.status,
      statusText: hit.statusText,
      headers,
    });
  } catch {
    return null;
  }
}

export async function storeEdgeCache(
  store: EdgeCacheStore | null,
  key: Request,
  response: Response,
  pathname: string,
): Promise<void> {
  if (!store || !isResponseEdgeCacheable(response)) return;
  try {
    const headers = new Headers(response.headers);
    const ttl = edgeCacheTtlSeconds(pathname);
    headers.set("cache-control", `public, max-age=${ttl}`);
    headers.delete("x-edge-cache");
    // Cloudflare Cache API ignores/rejects entries with `Vary: *`.
    if (headers.get("vary")?.trim() === "*") headers.delete("vary");
    const cloned = response.clone();
    const toCache = new Response(cloned.body, {
      status: cloned.status,
      statusText: cloned.statusText,
      headers,
    });
    await store.put(key, toCache);
  } catch {
    // Best effort: never fail a live request because of an edge cache write error.
  }
}
