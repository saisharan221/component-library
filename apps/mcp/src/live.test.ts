// Live checks of the Postgres catalog + full MCP stack. Opt-in: set MCP_TEST_DATABASE_URL to a
// seeded database (e.g. the local docker Postgres), otherwise the suite is skipped. Read-only.
import { describe, expect, test } from "bun:test";
import { createApp } from "./app.ts";
import { createDbCatalog } from "./data.ts";

const DATABASE_URL = process.env.MCP_TEST_DATABASE_URL;

function must<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`expected ${what}`);
  return value;
}

describe.skipIf(!DATABASE_URL)("live Postgres catalog", () => {
  const env = { DATABASE_URL, SITE_URL: "https://kesai.dev" };
  const catalog = createDbCatalog(env);

  test("listTypes / compare / getComponent", async () => {
    const types = await catalog.listTypes();
    expect(types.length).toBeGreaterThan(0);
    const compareType = must(types.find((t) => t.hasCompareSet) ?? types[0], "a type");
    const compare = must(await catalog.compare(compareType.type, { limit: 25 }), "a comparison");
    const first = must(compare.entries[0], "a compare entry");
    const again = await catalog.getComponent(first.id);
    expect(again?.id).toBe(first.id);
    expect(await catalog.getComponent("definitely/not-a-component")).toBeNull();
  });

  test("searchComponents applies SQL filters and escapes wildcards", async () => {
    const any = await catalog.searchComponents({ query: "a", limit: 25 });
    expect(any.length).toBeGreaterThan(0);
    const wild = await catalog.searchComponents({ query: "%_%", limit: 25 });
    expect(wild).toEqual([]);
    const withPrimitive = any.find((c) => c.facts.primitives.length > 0);
    if (withPrimitive) {
      const prim = must(withPrimitive.facts.primitives[0], "a primitive").toUpperCase();
      const hits = await catalog.searchComponents({ query: "a", primitive: prim, limit: 25 });
      expect(hits.length).toBeGreaterThan(0);
      for (const h of hits) {
        expect(h.facts.primitives.some((p) => p.toUpperCase().includes(prim))).toBe(true);
      }
    }
    const small = await catalog.searchComponents({ query: "a", maxSizeKb: 5, limit: 25 });
    for (const c of small) expect(c.sizeKB).toBeLessThanOrEqual(5);
  });

  test("libraries and shortlists", async () => {
    const libs = await catalog.listLibraries({ limit: 5 });
    expect(libs.length).toBeGreaterThan(0);
    const slug = must(libs[0], "a library").slug;
    const detail = must(await catalog.getLibrary(slug, { limit: 3 }), "library detail");
    expect(detail.library.slug).toBe(slug);
    expect(detail.previews.length).toBeLessThanOrEqual(3);
    expect(await catalog.listLibraries({ query: "%", limit: 5 })).toEqual([]);
    expect(await catalog.getPublicShortlist("definitely-not-a-shortlist")).toBeNull();
  });

  test("tools/call over HTTP against the live catalog", async () => {
    const app = createApp();
    const res = await app.request(
      "/mcp",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "list_libraries", arguments: { limit: 3 } },
        }),
      },
      env,
    );
    const body = await res.json();
    expect(body.result.isError).toBeUndefined();
    expect(body.result.structuredContent.libraries.length).toBeGreaterThan(0);
    expect(body.result.structuredContent.dbConfigured).toBeUndefined();
  });
});

describe.skipIf(!DATABASE_URL)("live Postgres sites", () => {
  const env = { DATABASE_URL, SITE_URL: "https://kesai.dev" };

  test("lists live sites and only approved parts", async () => {
    const { createDbSites } = await import("./sites.ts");
    const sites = createDbSites(env);
    const all = await sites.listSites();
    if (!all.length) return; // Sites not published into this database.
    const first = must(all[0], "a site");
    const detail = must(await sites.getSite(first.slug), "a site detail");
    expect(detail.screens.length).toBeGreaterThan(0);
    const type = detail.parts[0]?.componentType;
    if (type) {
      const parts = await sites.partsOfType(type, 10);
      expect(parts.every((p) => p.part.componentType === type)).toBe(true);
    }
    expect(await sites.getSite("definitely-not-a-site")).toBeNull();
  });
});

describe.skipIf(!DATABASE_URL)("live Postgres references", () => {
  const env = {
    DATABASE_URL,
    SITE_URL: "https://kesai.dev",
    PREVIEW_ORIGIN: "https://previews.kesai.dev",
  };

  test("find_references returns approved, diverse screens with absolute images", async () => {
    const { createDbSites } = await import("./sites.ts");
    const all = await createDbSites(env).listReferences();
    if (!all.length) return; // References not published into this database.
    const pattern = must(all[0]?.screen.patterns[0], "a pattern");
    const app = createApp();
    const res = await app.request(
      "/mcp",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "find_references", arguments: { pattern } },
        }),
      },
      env,
    );
    const body = await res.json();
    const refs = body.result.structuredContent.references as {
      site: string;
      imageUrl: string;
      whyItWorks: string[];
    }[];
    expect(refs.length).toBeGreaterThan(0);
    const sites = refs.map((r) => r.site);
    const distinct = new Set(
      all.filter((r) => r.screen.patterns.includes(pattern)).map((r) => r.site.slug),
    );
    // No product repeats while another product with this pattern is left out.
    expect(new Set(sites).size).toBe(Math.min(sites.length, distinct.size));
    for (const r of refs) {
      expect(r.imageUrl).toMatch(/^https:\/\//);
      expect(r.whyItWorks.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe.skipIf(!DATABASE_URL)("live Postgres design workflow", () => {
  const env = {
    DATABASE_URL,
    SITE_URL: "https://kesai.dev",
    PREVIEW_ORIGIN: "https://previews.kesai.dev",
  };

  test("find_references → check_design compares the page with the chosen reference's specs", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const app = createApp();
    const call = async (name: string, args: Record<string, unknown>) => {
      const res = await app.request(
        "/mcp",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "tools/call",
            params: { name, arguments: args },
          }),
        },
        env,
      );
      return (await res.json()).result;
    };
    const found = await call("find_references", { pattern: "table", mode: "platform" });
    const refs = found.structuredContent.references as { site: string; screen: string }[];
    if (!refs.length) return; // References not published into this database.
    const ids = refs.slice(0, 2).map((r) => `${r.site}/${r.screen}`);
    const audit = readFileSync(
      join(import.meta.dir, "design/fixtures/audits/strong-table.desktop.json"),
      "utf8",
    );
    const checked = await call("check_design", {
      audits: [audit],
      pattern: "table",
      references: ids,
      verbose: true,
    });
    const data = checked.structuredContent;
    expect(data.missing.join(" ")).not.toContain("Not find_references results");
    const spec = (data.findings as { id: string; measured: string }[]).find(
      (f) => f.id === "spec-type",
    );
    expect(spec).toBeDefined();
  });
});
