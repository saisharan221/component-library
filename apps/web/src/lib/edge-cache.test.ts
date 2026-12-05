import { describe, expect, it } from "bun:test";
import {
  buildEdgeCacheKey,
  EDGE_FEED_TTL_SECONDS,
  EDGE_HTML_TTL_SECONDS,
  EDGE_SEARCH_TTL_SECONDS,
  type EdgeCacheStore,
  edgeCacheTtlSeconds,
  isRequestEdgeCacheable,
  isResponseEdgeCacheable,
  matchEdgeCache,
  shouldSkipClerkMiddleware,
  storeEdgeCache,
} from "./edge-cache.ts";
import { PUBLIC_CACHE_CONTROL } from "./http-policy.ts";

function memoryStore(): { store: EdgeCacheStore; map: Map<string, Response> } {
  const map = new Map<string, Response>();
  const store: EdgeCacheStore = {
    async match(req) {
      const url = typeof req === "string" ? req : req.url;
      const found = map.get(url);
      return found ? found.clone() : undefined;
    },
    async put(req, res) {
      const url = typeof req === "string" ? req : req.url;
      map.set(url, res.clone());
    },
  };
  return { store, map };
}

describe("edge cache policy", () => {
  it("allows anonymous GET/HEAD to public SSR pages and skips private or signed-in requests", () => {
    expect(
      isRequestEdgeCacheable(new Request("https://kesai.dev/compare/dialog"), "/compare/dialog"),
    ).toBe(true);
    expect(
      isRequestEdgeCacheable(
        new Request("https://kesai.dev/sitemap.xml", { method: "HEAD" }),
        "/sitemap.xml",
      ),
    ).toBe(true);
    expect(
      isRequestEdgeCacheable(
        new Request("https://kesai.dev/compare/dialog", { method: "POST" }),
        "/compare/dialog",
      ),
    ).toBe(false);
    expect(isRequestEdgeCacheable(new Request("https://kesai.dev/shortlist"), "/shortlist")).toBe(
      false,
    );
    expect(
      isRequestEdgeCacheable(
        new Request("https://kesai.dev/compare/dialog", { headers: { cookie: "__session=abc" } }),
        "/compare/dialog",
      ),
    ).toBe(false);
    expect(
      isRequestEdgeCacheable(
        new Request("https://kesai.dev/compare/dialog", { headers: { authorization: "Bearer x" } }),
        "/compare/dialog",
      ),
    ).toBe(false);
  });

  it("versions cache keys by buildId, format (html vs md), and sorted query params", () => {
    const htmlKey = buildEdgeCacheKey(
      new Request("https://kesai.dev/libraries?b=2&a=1", { headers: { accept: "text/html" } }),
      "/libraries",
      "sha123",
    );
    const mdKey = buildEdgeCacheKey(
      new Request("https://kesai.dev/libraries?a=1&b=2", { headers: { accept: "text/markdown" } }),
      "/libraries",
      "sha123",
    );
    const nextBuild = buildEdgeCacheKey(
      new Request("https://kesai.dev/libraries?a=1&b=2", { headers: { accept: "text/html" } }),
      "/libraries",
      "sha999",
    );
    expect(htmlKey.url).toBe("https://kesai.dev/__edge_cache/sha123/html/libraries?a=1&b=2");
    expect(mdKey.url).toBe("https://kesai.dev/__edge_cache/sha123/md/libraries?a=1&b=2");
    expect(nextBuild.url).toBe("https://kesai.dev/__edge_cache/sha999/html/libraries?a=1&b=2");
  });

  it("stores 200 public responses with edge TTL and restores browser Cache-Control on HIT", async () => {
    const { store, map } = memoryStore();
    const req = new Request("https://kesai.dev/compare/dialog");
    const key = buildEdgeCacheKey(req, "/compare/dialog", "b1");
    const originRes = new Response("<html>ok</html>", {
      status: 200,
      headers: { "content-type": "text/html", "cache-control": PUBLIC_CACHE_CONTROL },
    });

    await storeEdgeCache(store, key, originRes, "/compare/dialog");
    expect(map.get(key.url)?.headers.get("cache-control")).toBe(
      `public, max-age=${EDGE_HTML_TTL_SECONDS}`,
    );

    const hit = await matchEdgeCache(store, key, "GET");
    expect(hit?.headers.get("x-edge-cache")).toBe("HIT");
    expect(hit?.headers.get("cache-control")).toBe(PUBLIC_CACHE_CONTROL);
    expect(await hit?.text()).toBe("<html>ok</html>");

    const headHit = await matchEdgeCache(store, key, "HEAD");
    expect(headHit?.headers.get("x-edge-cache")).toBe("HIT");
    expect(await headHit?.text()).toBe("");
  });

  it("never caches non-200, Set-Cookie, signed-in, or no-store responses", () => {
    expect(isResponseEdgeCacheable(new Response("err", { status: 500 }))).toBe(false);
    expect(isResponseEdgeCacheable(new Response("ok", { headers: { "set-cookie": "a=1" } }))).toBe(
      false,
    );
    expect(
      isResponseEdgeCacheable(
        new Response("ok", { headers: { "x-clerk-auth-status": "signed-in" } }),
      ),
    ).toBe(false);
    expect(
      isResponseEdgeCacheable(new Response("ok", { headers: { "cache-control": "no-store" } })),
    ).toBe(false);
    expect(edgeCacheTtlSeconds("/sitemap.xml")).toBe(EDGE_FEED_TTL_SECONDS);
    expect(edgeCacheTtlSeconds("/compare/dialog")).toBe(EDGE_HTML_TTL_SECONDS);
    expect(edgeCacheTtlSeconds("/api/search")).toBe(EDGE_SEARCH_TTL_SECONDS);
  });

  it("caches /design, /about, and non-empty /api/search?q=... while skipping empty search", () => {
    expect(isRequestEdgeCacheable(new Request("https://kesai.dev/design"), "/design")).toBe(true);
    expect(
      isRequestEdgeCacheable(new Request("https://kesai.dev/design/tells"), "/design/tells"),
    ).toBe(true);
    expect(isRequestEdgeCacheable(new Request("https://kesai.dev/about"), "/about")).toBe(true);
    expect(
      isRequestEdgeCacheable(new Request("https://kesai.dev/api/search?q=dialog"), "/api/search"),
    ).toBe(true);
    expect(
      isRequestEdgeCacheable(new Request("https://kesai.dev/api/search?q="), "/api/search"),
    ).toBe(false);
    expect(isRequestEdgeCacheable(new Request("https://kesai.dev/api/search"), "/api/search")).toBe(
      false,
    );
  });

  it("skips Clerk middleware only for anonymous public cacheable GET/HEAD requests", () => {
    expect(
      shouldSkipClerkMiddleware(new Request("https://kesai.dev/compare/dialog"), "/compare/dialog"),
    ).toBe(true);
    expect(shouldSkipClerkMiddleware(new Request("https://kesai.dev/design"), "/design")).toBe(
      true,
    );
    expect(
      shouldSkipClerkMiddleware(
        new Request("https://kesai.dev/compare/dialog", { headers: { cookie: "__session=tok" } }),
        "/compare/dialog",
      ),
    ).toBe(false);
    expect(
      shouldSkipClerkMiddleware(
        new Request("https://kesai.dev/compare/dialog", {
          headers: { cookie: "__client_uat=123456" },
        }),
        "/compare/dialog",
      ),
    ).toBe(false);
    expect(
      shouldSkipClerkMiddleware(
        new Request("https://kesai.dev/compare/dialog?__clerk_handshake=abc"),
        "/compare/dialog",
      ),
    ).toBe(false);
    expect(
      shouldSkipClerkMiddleware(new Request("https://kesai.dev/shortlist"), "/shortlist"),
    ).toBe(false);
    expect(
      shouldSkipClerkMiddleware(new Request("https://kesai.dev/agent/claim"), "/agent/claim"),
    ).toBe(false);
    expect(
      shouldSkipClerkMiddleware(new Request("https://kesai.dev/_serverFn/abc"), "/_serverFn/abc"),
    ).toBe(false);
  });
});
