import { describe, expect, it } from "bun:test";
import {
  cacheControlForPath,
  canonicalRedirectUrl,
  clerkOriginsFromPublishableKey,
  contentSecurityPolicy,
  DISCOVERY_LINK_HEADER,
  isAgentPagePath,
  NO_STORE,
  PUBLIC_CACHE_CONTROL,
  prefersMarkdown,
  securityHeaders,
} from "./http-policy.ts";

describe("canonical host", () => {
  it("301s www.kesai.dev onto the apex and keeps the path and query", () => {
    expect(canonicalRedirectUrl("https://www.kesai.dev/compare/dialog?x=1")).toBe(
      "https://kesai.dev/compare/dialog?x=1",
    );
    expect(canonicalRedirectUrl("http://www.kesai.dev/")).toBe("https://kesai.dev/");
  });

  it("leaves the apex and other hosts alone", () => {
    expect(canonicalRedirectUrl("https://kesai.dev/compare")).toBeNull();
    expect(canonicalRedirectUrl("https://mcp.kesai.dev/mcp")).toBeNull();
    expect(canonicalRedirectUrl("http://localhost:3000/")).toBeNull();
  });
});

describe("security headers", () => {
  const prod = {
    requestUrl: "https://kesai.dev/compare/dialog",
    previewOrigin: "https://previews.kesai.dev",
    clerkEnabled: false,
  };

  it("sets the launch set on https://kesai.dev", () => {
    const headers = securityHeaders(prod);
    expect(headers["strict-transport-security"]).toBe("max-age=31536000; includeSubDomains");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["content-security-policy"]).toContain("frame-src https://previews.kesai.dev");
    expect(headers["content-security-policy"]).toContain("https://kesai.dev/media/design/builds/");
    expect(headers["content-security-policy"]).not.toContain("clerk");
  });

  it("adds Clerk frame, script, and connect hosts only when Clerk is enabled", () => {
    const customKey = `pk_live_${btoa("clerk.example.com$")}`;
    expect(clerkOriginsFromPublishableKey(customKey)).toEqual([
      "https://clerk.example.com",
      "https://accounts.example.com",
    ]);
    const csp = contentSecurityPolicy({
      ...prod,
      clerkEnabled: true,
      clerkPublishableKey: customKey,
    });
    expect(csp).toContain("script-src 'self' 'unsafe-inline' https://clerk.example.com");
    expect(csp).not.toContain("https://*.clerk.accounts.dev");
    expect(csp).toContain("https://*.clerk.com");
    expect(csp).toContain("https://*.protect.clerk.com:*");
    expect(csp).toContain("font-src 'self' data:");
    expect(csp).toContain(
      "frame-src https://previews.kesai.dev https://kesai.dev/media/design/builds/ https://clerk.example.com https://accounts.example.com https://*.clerk.com https://challenges.cloudflare.com",
    );
    expect(csp).toContain("https://challenges.cloudflare.com");
    expect(csp).toContain("https://clerk-telemetry.com");

    // Without a custom Clerk domain, fall back to Clerk's shared dev wildcard.
    const devCsp = contentSecurityPolicy({ ...prod, clerkEnabled: true });
    expect(devCsp).toContain("https://*.clerk.accounts.dev");
  });

  it("allows WordPress.com and Gravatar images only when a CMS is configured", () => {
    const without = contentSecurityPolicy(prod);
    expect(without).not.toContain("wordpress.com");
    expect(without).not.toContain("gravatar");

    const csp = contentSecurityPolicy({ ...prod, cmsOrigin: "https://kesai.wordpress.com/" });
    const imgSrc = csp.split("; ").find((d) => d.startsWith("img-src ")) ?? "";
    expect(imgSrc).toBe(
      "img-src 'self' data: blob: https://previews.kesai.dev https://kesai.wordpress.com https://*.wp.com https://*.files.wordpress.com https://*.wordpress.com https://secure.gravatar.com https://*.gravatar.com",
    );
    // Images only: scripts, frames and connections stay locked down.
    expect(csp).toContain("script-src 'self' 'unsafe-inline';");
    expect(csp).toContain(
      "frame-src https://previews.kesai.dev https://kesai.dev/media/design/builds/;",
    );
  });

  it("adds a custom-domain CMS origin to img-src and ignores invalid ones", () => {
    const custom = contentSecurityPolicy({ ...prod, cmsOrigin: "https://cms.kesai.dev/blog" });
    expect(custom).toContain("https://cms.kesai.dev https://*.wp.com");
    const invalid = contentSecurityPolicy({ ...prod, cmsOrigin: "javascript:alert(1)" });
    expect(invalid).not.toContain("javascript");
    expect(invalid).toContain("https://*.files.wordpress.com");
  });

  it("allows Webflow CDN image hosts only when Webflow CMS is enabled", () => {
    const without = contentSecurityPolicy(prod);
    expect(without).not.toContain("website-files.com");
    const withWf = contentSecurityPolicy({ ...prod, webflowEnabled: true });
    expect(withWf).toContain("https://cdn.prod.website-files.com");
    expect(withWf).toContain("https://uploads-ssl.webflow.com");
    expect(withWf).toContain("script-src 'self' 'unsafe-inline';");
  });

  it("allows Google Tag Manager and GA4 hosts only when GTM is enabled", () => {
    const without = contentSecurityPolicy(prod);
    expect(without).not.toContain("googletagmanager.com");
    expect(without).not.toContain("google-analytics.com");

    const withGtm = contentSecurityPolicy({ ...prod, gtmEnabled: true });
    const directive = (name: string) =>
      withGtm.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";
    expect(directive("script-src")).toContain(
      "https://www.googletagmanager.com https://www.google-analytics.com https://api.videntic.com",
    );
    expect(directive("connect-src")).toContain(
      "https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://api.videntic.com",
    );
    expect(directive("img-src")).toContain(
      "https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com",
    );
    expect(directive("frame-src")).toContain("https://www.googletagmanager.com");
  });

  it("sets HSTS and CSP on self-hosted HTTPS hosts and skips localhost", () => {
    const selfHosted = securityHeaders({
      ...prod,
      requestUrl: "https://ui.example.com/compare/dialog",
    });
    expect(selfHosted["strict-transport-security"]).toBe("max-age=31536000; includeSubDomains");
    expect(selfHosted["content-security-policy"]).toContain("default-src 'self'");

    const local = securityHeaders({
      ...prod,
      requestUrl: "http://localhost:3000/",
    });
    expect(local["x-content-type-options"]).toBe("nosniff");
    expect(local["strict-transport-security"]).toBeUndefined();
    expect(local["content-security-policy"]).toBeUndefined();

    const localHttps = securityHeaders({
      ...prod,
      requestUrl: "https://localhost:3000/",
    });
    expect(localHttps["strict-transport-security"]).toBeUndefined();
    expect(localHttps["content-security-policy"]).toBeUndefined();
  });
});

describe("cache control", () => {
  it("caches the public SSR surface and refuses the private routes", () => {
    for (const path of [
      "/",
      "/compare",
      "/compare/dialog",
      "/components",
      "/components/button",
      "/libraries",
      "/libraries/shadcn",
      "/sites",
      "/sites/",
      "/sites/grafana",
      "/design",
      "/design/tells",
      "/about",
      "/about/methodology",
      "/c/shadcn/button",
      "/sitemap.xml",
      "/llms.txt",
      "/blog",
      "/blog/",
      "/blog/my-post",
      "/blog/rss.xml",
    ]) {
      expect(cacheControlForPath(path)).toBe(PUBLIC_CACHE_CONTROL);
    }
    expect(cacheControlForPath("/api/health")).toBe(NO_STORE);
    expect(cacheControlForPath("/shortlist")).toBe(NO_STORE);
    expect(cacheControlForPath("/submit")).toBe(NO_STORE);
    expect(cacheControlForPath("/search")).toBe(NO_STORE);
    expect(cacheControlForPath("/search/")).toBe(NO_STORE);
  });

  it("keeps edge HTML short-lived so a deploy never serves pages pointing at removed assets", () => {
    expect(PUBLIC_CACHE_CONTROL).toBe("public, max-age=0, s-maxage=60, stale-while-revalidate=60");
    const seconds = (directive: string) =>
      Number(PUBLIC_CACHE_CONTROL.match(new RegExp(`${directive}=(\\d+)`))?.[1] ?? Number.NaN);
    expect(seconds("max-age")).toBe(0);
    expect(seconds("s-maxage") + seconds("stale-while-revalidate")).toBeLessThanOrEqual(120);
  });

  it("leaves routes that set their own policy, including search, unset", () => {
    expect(cacheControlForPath("/api/search")).toBeNull();
    expect(cacheControlForPath("/unknown-custom-route")).toBeNull();
  });
});

describe("agent discovery headers and markdown negotiation", () => {
  it("exposes RFC 8288 discovery Link relations", () => {
    expect(DISCOVERY_LINK_HEADER).toContain('rel="api-catalog"');
    expect(DISCOVERY_LINK_HEADER).toContain('rel="service-desc"');
    expect(DISCOVERY_LINK_HEADER).toContain('rel="service-doc"');
    expect(DISCOVERY_LINK_HEADER).toContain('rel="describedby"');
  });

  it("matches public HTML pages and skips API/well-known/assets", () => {
    expect(isAgentPagePath("/")).toBe(true);
    expect(isAgentPagePath("/compare/dialog")).toBe(true);
    expect(isAgentPagePath("/libraries/mui")).toBe(true);
    expect(isAgentPagePath("/sites")).toBe(true);
    expect(isAgentPagePath("/sites/grafana")).toBe(true);
    expect(isAgentPagePath("/about/methodology")).toBe(true);
    expect(isAgentPagePath("/blog")).toBe(true);
    expect(isAgentPagePath("/blog/")).toBe(true);
    expect(isAgentPagePath("/blog/my-post")).toBe(true);
    expect(isAgentPagePath("/blog/rss.xml")).toBe(false);
    expect(isAgentPagePath("/blogroll")).toBe(false);
    expect(isAgentPagePath("/api/search")).toBe(false);
    expect(isAgentPagePath("/.well-known/api-catalog")).toBe(false);
    expect(isAgentPagePath("/assets/app.js")).toBe(false);
  });

  it("only selects markdown when explicitly preferred over HTML", () => {
    expect(prefersMarkdown("text/markdown")).toBe(true);
    expect(prefersMarkdown("text/markdown;q=1, text/html;q=0.9")).toBe(true);
    expect(prefersMarkdown("text/markdown, text/html")).toBe(true);
    expect(prefersMarkdown("text/html,application/xhtml+xml,*/*;q=0.8")).toBe(false);
    expect(prefersMarkdown("text/html, text/markdown;q=0.5")).toBe(false);
    expect(prefersMarkdown("text/markdown;q=0")).toBe(false);
    expect(prefersMarkdown("*/*")).toBe(false);
    expect(prefersMarkdown(null)).toBe(false);
  });
});
