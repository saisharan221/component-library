import { describe, expect, test } from "bun:test";
import {
  createDbCatalog,
  emptyCatalog,
  escapeLike,
  fetchSourceFiles,
  kesaiUrls,
  likePattern,
  parseComponentId,
  previewAssetUrl,
  searchTokens,
  typeSlug,
} from "./data.ts";
import { connectionString, siteConfig } from "./env.ts";

const ORIGIN = "https://previews.kesai.dev";

describe("escapeLike", () => {
  test("escapes %, _ and backslash", () => {
    expect(escapeLike("100%_a\\b")).toBe("100\\%\\_a\\\\b");
    expect(likePattern("50%")).toBe("%50\\%%");
    expect(escapeLike("plain")).toBe("plain");
  });
});

describe("search helpers", () => {
  test("searchTokens dedupes, lowercases and caps", () => {
    expect(searchTokens("  Date  picker, DATE ")).toEqual(["date", "picker"]);
    expect(searchTokens("a b c d e f g h")).toHaveLength(6);
  });

  test("typeSlug normalises human labels", () => {
    expect(typeSlug("Date Picker")).toBe("date-picker");
    expect(typeSlug("data_table")).toBe("data-table");
    expect(typeSlug("<script>")).toBe("script");
  });

  test("parseComponentId", () => {
    expect(parseComponentId("shadcn/button")).toEqual({ lib: "shadcn", item: "button" });
    expect(parseComponentId("lib/blocks/hero")).toEqual({ lib: "lib", item: "blocks/hero" });
    for (const bad of ["nope", "/x", "x/", "x/../y", "x//y", "x/./y"]) {
      expect(parseComponentId(bad)).toBeNull();
    }
  });
});

describe("previewAssetUrl", () => {
  test("resolves relative paths on the preview origin", () => {
    expect(previewAssetUrl(ORIGIN, "shadcn/src/button.json")).toBe(
      "https://previews.kesai.dev/shadcn/src/button.json",
    );
    expect(previewAssetUrl(ORIGIN, "/shadcn/x.json")).toBe(
      "https://previews.kesai.dev/shadcn/x.json",
    );
    expect(previewAssetUrl(`${ORIGIN}/`, "a.json")).toBe("https://previews.kesai.dev/a.json");
  });

  test("accepts absolute URLs only on the same origin", () => {
    expect(previewAssetUrl(ORIGIN, "https://previews.kesai.dev/a.json")).toBe(
      "https://previews.kesai.dev/a.json",
    );
    for (const bad of [
      "https://evil.example/a.json",
      "http://previews.kesai.dev/a.json",
      "https://previews.kesai.dev.evil.example/a.json",
      "https://previews.kesai.dev@evil.example/a.json",
      "//evil.example/a.json",
      "javascript:alert(1)",
      "data:application/json,{}",
      "file:///etc/passwd",
    ]) {
      expect(previewAssetUrl(ORIGIN, bad)).toBeNull();
    }
  });

  test("returns null for empty input or a bad origin", () => {
    expect(previewAssetUrl(ORIGIN, null)).toBeNull();
    expect(previewAssetUrl(ORIGIN, "")).toBeNull();
    expect(previewAssetUrl("not a url", "a.json")).toBeNull();
  });

  test("`..` cannot climb out of the origin", () => {
    expect(previewAssetUrl(ORIGIN, "../../escape.json")).toBe(
      "https://previews.kesai.dev/escape.json",
    );
  });
});

describe("kesaiUrls", () => {
  const urls = kesaiUrls("https://kesai.dev/");
  test("encodes every dynamic segment", () => {
    expect(urls.compare("date picker")).toBe("https://kesai.dev/compare/date%20picker");
    expect(urls.library("a/b?c")).toBe("https://kesai.dev/libraries/a%2Fb%3Fc");
    expect(urls.component("my lib", "blocks/hero #1")).toBe(
      "https://kesai.dev/c/my%20lib/blocks/hero%20%231",
    );
    expect(urls.shortlist("x&y")).toBe("https://kesai.dev/shortlist?list=x%26y");
  });
});

describe("env helpers", () => {
  test("siteConfig falls back to Kesai defaults and strips trailing slashes", () => {
    expect(siteConfig(undefined)).toEqual({
      siteName: "Kesai",
      siteUrl: "https://kesai.dev",
      previewOrigin: "https://previews.kesai.dev",
    });
    expect(
      siteConfig({ SITE_URL: "https://x.dev/", PREVIEW_ORIGIN: "javascript:1" }),
    ).toMatchObject({
      siteUrl: "https://x.dev",
      previewOrigin: "https://previews.kesai.dev",
    });
  });

  test("connectionString prefers Hyperdrive", () => {
    expect(connectionString({})).toBeNull();
    expect(connectionString({ DATABASE_URL: " " })).toBeNull();
    expect(connectionString({ DATABASE_URL: "postgres://a" })).toBe("postgres://a");
    expect(
      connectionString({
        DATABASE_URL: "postgres://a",
        HYPERDRIVE: { connectionString: "postgres://h" },
      }),
    ).toBe("postgres://h");
  });

  test("createDbCatalog without a connection is the empty catalog", () => {
    expect(createDbCatalog({})).toBe(emptyCatalog);
    expect(createDbCatalog({ DATABASE_URL: "postgres://a" }).configured).toBe(true);
  });
});

describe("fetchSourceFiles", () => {
  const json = (body: unknown, init?: ResponseInit) =>
    new Response(JSON.stringify(body), {
      headers: { "content-type": "application/json" },
      ...init,
    });
  const files = { files: [{ path: "a.tsx", content: "x" }] };

  test("fetches and validates source JSON on the preview origin", async () => {
    const seen: { url: string; init?: RequestInit }[] = [];
    const result = await fetchSourceFiles(ORIGIN, "lib/src/a.json", {
      fetch: (async (url: string, init?: RequestInit) => {
        seen.push({ url, init });
        return json(files);
      }) as unknown as typeof fetch,
    });
    expect(result).toEqual({ ok: true, files: files.files });
    expect(seen).toHaveLength(1);
    expect(seen[0]?.url).toBe("https://previews.kesai.dev/lib/src/a.json");
    expect(seen[0]?.init?.redirect).toBe("manual");
    expect(seen[0]?.init?.signal).toBeInstanceOf(AbortSignal);
  });

  test("never fetches cross-origin URLs", async () => {
    let called = false;
    const result = await fetchSourceFiles(ORIGIN, "https://evil.example/a.json", {
      fetch: (async () => {
        called = true;
        return json(files);
      }) as unknown as typeof fetch,
    });
    expect(called).toBe(false);
    expect(result).toEqual({
      ok: false,
      reason: "Source URL is not on the Kesai preview origin; refusing to fetch.",
    });
  });

  test("reports a missing source path", async () => {
    expect(await fetchSourceFiles(ORIGIN, null)).toEqual({
      ok: false,
      reason: "No source bundle is published for this component.",
    });
  });

  test("treats redirects and errors as unavailable", async () => {
    const redirect = await fetchSourceFiles(ORIGIN, "a.json", {
      fetch: (async () =>
        new Response(null, {
          status: 302,
          headers: { location: "https://evil.example" },
        })) as unknown as typeof fetch,
    });
    expect(redirect).toEqual({ ok: false, reason: "Source bundle unavailable (HTTP 302)." });
    const thrown = await fetchSourceFiles(ORIGIN, "a.json", {
      fetch: (async () => {
        throw new TypeError("network down");
      }) as unknown as typeof fetch,
    });
    expect(thrown).toEqual({ ok: false, reason: "Source bundle could not be fetched." });
  });

  test("enforces the size limit via content-length and while streaming", async () => {
    const declared = await fetchSourceFiles(ORIGIN, "a.json", {
      maxBytes: 100,
      fetch: (async () =>
        new Response("{}", { headers: { "content-length": "5000" } })) as unknown as typeof fetch,
    });
    expect(declared).toEqual({ ok: false, reason: "Source bundle exceeds 100 bytes." });

    const big = JSON.stringify({ files: [{ path: "a", content: "x".repeat(600 * 1024) }] });
    const streamed = await fetchSourceFiles(ORIGIN, "a.json", {
      fetch: (async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              const bytes = new TextEncoder().encode(big);
              for (let i = 0; i < bytes.length; i += 64 * 1024) {
                controller.enqueue(bytes.slice(i, i + 64 * 1024));
              }
              controller.close();
            },
          }),
        )) as unknown as typeof fetch,
    });
    expect(streamed).toEqual({ ok: false, reason: "Source bundle exceeds 512 KB." });
  });

  test("times out slow responses", async () => {
    const result = await fetchSourceFiles(ORIGIN, "a.json", {
      timeoutMs: 20,
      fetch: ((_url: string, init?: RequestInit) =>
        new Promise((_, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        })) as unknown as typeof fetch,
    });
    expect(result).toEqual({ ok: false, reason: "Source bundle fetch timed out." });
  });

  test("rejects malformed bundles", async () => {
    const notJson = await fetchSourceFiles(ORIGIN, "a.json", {
      fetch: (async () => new Response("<html>")) as unknown as typeof fetch,
    });
    expect(notJson).toEqual({ ok: false, reason: "Source bundle is not valid JSON." });
    const wrongShape = await fetchSourceFiles(ORIGIN, "a.json", {
      fetch: (async () => json({ files: [] })) as unknown as typeof fetch,
    });
    expect(wrongShape).toEqual({ ok: false, reason: "Source bundle has an unexpected format." });
  });
});
