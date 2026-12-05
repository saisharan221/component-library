import { clerkMiddleware } from "@clerk/tanstack-react-start/server";
import {
  createCsrfMiddleware,
  createIsomorphicFn,
  createMiddleware,
  createStart,
} from "@tanstack/react-start";
import { AGENT_AUTH_PATHS, handleAgentAuth } from "./lib/agent-auth.ts";
import { handleAgentDiscovery } from "./lib/agent-discovery.ts";
import {
  buildEdgeCacheKey,
  isRequestEdgeCacheable,
  matchEdgeCache,
  resolveEdgeCacheStore,
  shouldSkipClerkMiddleware,
  storeEdgeCache,
} from "./lib/edge-cache.ts";
import {
  cacheControlForPath,
  clerkOriginsFromPublishableKey,
  DISCOVERY_LINK_HEADER,
  isAgentPagePath,
  PUBLIC_CACHE_CONTROL,
  securityHeaders,
} from "./lib/http-policy.ts";
import { canonicalRequestRedirectUrl } from "./lib/https-redirect.ts";
import { site } from "./lib/site.ts";

const EDGE_BUILD_ID = typeof __KESAI_BUILD_ID__ === "string" ? __KESAI_BUILD_ID__ : "dev";

const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

// Clerk's middleware throws when CLERK_SECRET_KEY is missing, so only mount it when auth is
// fully configured. Local dev, CI builds and smoke tests run cleanly without Clerk keys.
const isClerkConfigured = createIsomorphicFn()
  .server(() => Boolean(process.env.CLERK_SECRET_KEY && process.env.VITE_CLERK_PUBLISHABLE_KEY))
  .client(() => false);

function previewOrigin(): string {
  const raw = process.env.PREVIEW_ORIGIN?.trim();
  if (!raw) return "https://previews.kesai.dev";
  try {
    return new URL(raw).origin;
  } catch {
    return "https://previews.kesai.dev";
  }
}

function appendVary(headers: Headers, value: string) {
  const current = headers.get("vary");
  if (!current) {
    headers.set("vary", value);
    return;
  }
  const existing = current
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  if (!existing.includes(value.toLowerCase())) {
    headers.set("vary", `${current}, ${value}`);
  }
}

const edgeMiddleware = createMiddleware({ type: "request" }).server(
  async ({ request, pathname, next }) => {
    const redirectTo = canonicalRequestRedirectUrl(request.url);
    if (redirectTo) {
      const response = new Response(null, {
        status: 301,
        headers: { location: redirectTo },
      });
      applySecurity(response, request);
      return response;
    }

    const normalizedPath =
      pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
    if (AGENT_AUTH_PATHS.has(normalizedPath)) {
      const [{ createDbAgentAuthStore }, { env: cfEnv }, { rateLimitExceeded }] = await Promise.all(
        [
          import("./lib/agent-auth.server.ts"),
          import("cloudflare:workers"),
          import("./lib/rate-limit.ts"),
        ],
      );
      const authRes = await handleAgentAuth(request, normalizedPath, {
        siteUrl: site.SITE_URL,
        store: createDbAgentAuthStore(),
        isWriteRateLimited: (req) => rateLimitExceeded(cfEnv.SUBMIT_RATE_LIMITER, req),
        isTokenRateLimited: (req) => rateLimitExceeded(cfEnv.SEARCH_RATE_LIMITER, req),
      });
      if (authRes) {
        applySecurity(authRes, request);
        return authRes;
      }
    }

    const edgeStore = isRequestEdgeCacheable(request, pathname) ? resolveEdgeCacheStore() : null;
    const edgeKey = edgeStore ? buildEdgeCacheKey(request, pathname, EDGE_BUILD_ID) : null;
    if (edgeKey) {
      const cached = await matchEdgeCache(edgeStore, edgeKey, request.method);
      if (cached) return cached;
    }

    const clerkIssuer = isClerkConfigured()
      ? (clerkOriginsFromPublishableKey(process.env.VITE_CLERK_PUBLISHABLE_KEY)[0] ?? null)
      : null;

    const discovery = await handleAgentDiscovery(request, pathname, {
      site: {
        siteName: site.SITE_NAME,
        siteTagline: site.SITE_TAGLINE,
        siteUrl: site.SITE_URL,
        mcpUrl: site.MCP_URL,
        clerkIssuer,
      },
      isSearchRateLimited: async (req) => {
        const [{ env: cfEnv }, { rateLimitExceeded }] = await Promise.all([
          import("cloudflare:workers"),
          import("./lib/rate-limit.ts"),
        ]);
        return rateLimitExceeded(cfEnv.SEARCH_RATE_LIMITER, req);
      },
      search: async (query) => {
        const { searchCatalog } = await import("./lib/catalog.server.ts");
        return searchCatalog(query);
      },
      // `Accept: text/markdown` on /blog and /blog/<slug> returns the real WordPress article.
      blogMarkdown: async (path) => {
        const { getBlogMarkdown } = await import("./lib/wordpress.server.ts");
        return getBlogMarkdown(path);
      },
    });
    if (discovery) {
      applySecurity(discovery, request);
      if (edgeKey && request.method === "GET") {
        await storeEdgeCache(edgeStore, edgeKey, discovery, pathname);
        discovery.headers.set("x-edge-cache", "MISS");
      }
      return discovery;
    }

    const result = await next();
    applySecurity(result.response, request);
    const hasAuthSession =
      result.response.headers.get("x-clerk-auth-status") === "signed-in" ||
      result.response.headers.has("set-cookie") ||
      Boolean(request.headers.get("cookie")?.includes("__session="));
    const cache = hasAuthSession ? "private, no-store" : cacheControlForPath(pathname);
    // A handler that opted out of caching (e.g. the RSS feed during a CMS outage) keeps no-store.
    const handlerNoStore = /\bno-store\b/i.test(result.response.headers.get("cache-control") ?? "");
    if (cache && !(handlerNoStore && cache === PUBLIC_CACHE_CONTROL)) {
      result.response.headers.set("cache-control", cache);
    }
    if (isAgentPagePath(pathname)) {
      result.response.headers.set("link", DISCOVERY_LINK_HEADER);
      appendVary(result.response.headers, "Accept");
    }
    if (edgeKey && request.method === "GET" && !hasAuthSession && !handlerNoStore) {
      await storeEdgeCache(edgeStore, edgeKey, result.response, pathname);
      result.response.headers.set("x-edge-cache", "MISS");
    }
    return result;
  },
);

function applySecurity(response: Response, request: Request) {
  const headers = securityHeaders({
    requestUrl: request.url,
    previewOrigin: previewOrigin(),
    clerkEnabled: isClerkConfigured(),
    clerkPublishableKey: process.env.VITE_CLERK_PUBLISHABLE_KEY,
    cmsOrigin: process.env.CMS_ORIGIN,
    webflowEnabled: Boolean(process.env.WEBFLOW_API_TOKEN && process.env.WEBFLOW_COLLECTION_ID),
    gtmEnabled: Boolean(site.GTM_ID || process.env.VITE_GTM_ID),
  });
  for (const [name, value] of Object.entries(headers)) {
    response.headers.set(name, value);
  }
}

// Skip Clerk backend request authentication on purely anonymous GET/HEAD requests to public
// cacheable pages (saves Worker CPU on bots and signed-out SSR misses). Signed-in visitors,
// Clerk handshakes, auth routes, and server functions always run `clerkMiddleware()` normally.
const clerkRequestMiddleware = createMiddleware({ type: "request" }).server(async (ctx) => {
  if (shouldSkipClerkMiddleware(ctx.request, ctx.pathname)) {
    return ctx.next();
  }
  const inner = clerkMiddleware() as unknown as {
    options?: { server?: (args: typeof ctx) => Promise<Awaited<ReturnType<typeof ctx.next>>> };
  };
  if (typeof inner.options?.server === "function") {
    return inner.options.server(ctx);
  }
  return ctx.next();
});

export const startInstance = createStart(() => ({
  requestMiddleware: isClerkConfigured()
    ? [edgeMiddleware, csrfMiddleware, clerkRequestMiddleware]
    : [edgeMiddleware, csrfMiddleware],
}));
