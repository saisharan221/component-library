import { describe, expect, it } from "bun:test";
import { canonicalRequestRedirectUrl } from "./https-redirect.ts";

describe("canonical production request redirect", () => {
  it("upgrades HTTP apex requests and preserves the path and query", () => {
    expect(canonicalRequestRedirectUrl("http://kesai.dev/")).toBe("https://kesai.dev/");
    expect(canonicalRequestRedirectUrl("http://kesai.dev/compare/calendar?x=1&view=dark")).toBe(
      "https://kesai.dev/compare/calendar?x=1&view=dark",
    );
    expect(canonicalRequestRedirectUrl("http://kesai.dev/blog/a%20b?next=%2Fcompare")).toBe(
      "https://kesai.dev/blog/a%20b?next=%2Fcompare",
    );
  });

  it("keeps www canonicalization in one hop", () => {
    for (const protocol of ["http:", "https:"]) {
      expect(canonicalRequestRedirectUrl(`${protocol}//www.kesai.dev/compare/calendar?x=1`)).toBe(
        "https://kesai.dev/compare/calendar?x=1",
      );
    }
  });

  it("does not loop on HTTPS or redirect local, preview, or unrelated hosts", () => {
    for (const url of [
      "https://kesai.dev/compare/calendar?x=1",
      "http://localhost:3000/",
      "http://127.0.0.1:3000/",
      "http://[::1]:3000/",
      "http://previews.kesai.dev/",
      "https://mcp.kesai.dev/mcp",
      "http://ui.example.com/",
      "http://kesai.dev.example.com/",
      "ftp://kesai.dev/",
      "not a URL",
    ]) {
      expect(canonicalRequestRedirectUrl(url)).toBeNull();
    }
  });
});
