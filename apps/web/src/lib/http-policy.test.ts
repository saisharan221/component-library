import { describe, expect, it } from "bun:test";
import {
  cacheControlForPath,
  canonicalRedirectUrl,
  contentSecurityPolicy,
  NO_STORE,
  PUBLIC_CACHE_CONTROL,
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
    expect(headers["content-security-policy"]).not.toContain("clerk");
  });

  it("adds Clerk frame, script, and connect hosts only when Clerk is enabled", () => {
    const csp = contentSecurityPolicy({ ...prod, clerkEnabled: true });
    expect(csp).toContain("frame-src https://previews.kesai.dev https://*.clerk.accounts.dev");
    expect(csp).toContain("https://challenges.cloudflare.com");
    expect(csp).toContain("https://api.clerk.com");
  });

  it("skips HSTS and CSP off the production host", () => {
    const headers = securityHeaders({
      ...prod,
      requestUrl: "http://localhost:3000/",
    });
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["strict-transport-security"]).toBeUndefined();
    expect(headers["content-security-policy"]).toBeUndefined();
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
      "/c/shadcn/button",
      "/sitemap.xml",
      "/llms.txt",
    ]) {
      expect(cacheControlForPath(path)).toBe(PUBLIC_CACHE_CONTROL);
    }
    expect(cacheControlForPath("/api/health")).toBe(NO_STORE);
    expect(cacheControlForPath("/shortlist")).toBe(NO_STORE);
    expect(cacheControlForPath("/submit")).toBe(NO_STORE);
  });

  it("leaves routes that set their own policy, including search, unset", () => {
    expect(cacheControlForPath("/api/search")).toBeNull();
    expect(cacheControlForPath("/about")).toBeNull();
  });
});
