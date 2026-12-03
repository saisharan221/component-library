import { describe, expect, it } from "bun:test";
import { cacheControlForPath, canonicalRedirectUrl } from "./audit-http-policy.ts";
import { NO_STORE, PUBLIC_CACHE_CONTROL } from "./http-policy.ts";

describe("technical audit HTTP policy", () => {
  it("upgrades apex HTTP while preserving paths and queries", () => {
    expect(canonicalRedirectUrl("http://kesai.dev/")).toBe("https://kesai.dev/");
    expect(canonicalRedirectUrl("http://kesai.dev/compare/calendar?x=1")).toBe(
      "https://kesai.dev/compare/calendar?x=1",
    );
  });

  it("retains www canonicalization without redirecting HTTPS apex or unrelated hosts", () => {
    expect(canonicalRedirectUrl("http://www.kesai.dev/about?x=1")).toBe(
      "https://kesai.dev/about?x=1",
    );
    expect(canonicalRedirectUrl("https://www.kesai.dev/")).toBe("https://kesai.dev/");
    for (const url of [
      "https://kesai.dev/",
      "http://localhost:3000/",
      "http://mcp.kesai.dev/mcp",
      "http://kesai.dev.example.com/",
      "not a URL",
    ]) {
      expect(canonicalRedirectUrl(url)).toBeNull();
    }
  });

  it("uses the existing short-lived public policy for About pages", () => {
    for (const path of ["/about", "/about/", "/about/methodology", "/about/methodology/"]) {
      expect(cacheControlForPath(path)).toBe(PUBLIC_CACHE_CONTROL);
    }
    expect(cacheControlForPath("/aboutness")).toBeNull();
  });

  it("preserves private routes and existing public routes", () => {
    for (const path of ["/shortlist", "/submit", "/search", "/api/health"]) {
      expect(cacheControlForPath(path)).toBe(NO_STORE);
    }
    expect(cacheControlForPath("/compare/calendar")).toBe(PUBLIC_CACHE_CONTROL);
    expect(cacheControlForPath("/api/search")).toBeNull();
  });
});
