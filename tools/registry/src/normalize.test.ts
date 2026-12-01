import { describe, expect, test } from "bun:test";
import {
  computeRankingScore,
  finalAdapter,
  guessPricing,
  installCommand,
  isIngestable,
  isPreviewable,
  type LibraryRecord,
  matchesOnly,
  normalizeItems,
  registryIndexCandidates,
  repoCandidates,
  slugify,
  toItemRows,
  toLibraryRow,
} from "./normalize.ts";

const baseLib = (over: Partial<LibraryRecord> = {}): LibraryRecord => ({
  slug: "magicui",
  name: "Magic UI",
  namespace: "@magicui",
  homepage: "https://magicui.design",
  description: "",
  urlTemplate: "https://magicui.design/r/{name}.json",
  adapter: "registry",
  framework: "react",
  featured: true,
  curated: true,
  source: "curated",
  health: { status: "healthy", score: 99, hidden: false, checkedAt: null },
  indexRanking: { score: 90, itemCount: 100 },
  ...over,
});

describe("slugify", () => {
  test("strips @, parentheticals and punctuation", () => {
    expect(slugify("@magicui")).toBe("magicui");
    expect(slugify("shadcn/ui")).toBe("shadcn-ui");
    expect(slugify("Origin UI / coss")).toBe("origin-ui-coss");
    expect(slugify("Foo (beta) UI!")).toBe("foo-ui");
  });
});

describe("matchesOnly", () => {
  test("no filter matches everything", () => {
    expect(matchesOnly(undefined, { name: "x" })).toBe(true);
  });
  test("matches slug, slugified name or namespace", () => {
    const only = new Set(["shadcn-ui"]);
    expect(matchesOnly(only, { slug: "shadcn", name: "shadcn/ui", namespace: "@shadcn" })).toBe(
      true,
    );
    expect(matchesOnly(new Set(["shadcn"]), { slug: "shadcn", name: "shadcn/ui" })).toBe(true);
    expect(matchesOnly(new Set(["@magicui"]), { name: "Magic UI", namespace: "@magicui" })).toBe(
      true,
    );
    expect(matchesOnly(new Set(["magicui"]), { name: "Magic UI", namespace: "@magicui" })).toBe(
      true,
    );
    expect(matchesOnly(only, { slug: "magicui", name: "Magic UI" })).toBe(false);
  });
});

describe("normalizeItems", () => {
  test("drops invalid entries, dedupes by name, classifies role and type", () => {
    const items = normalizeItems([
      null,
      { title: "no name" },
      { name: "button-demo", type: "registry:example", files: [{ path: "button-demo.tsx" }] },
      { name: "button-demo", type: "registry:example" },
      { name: "date-picker", type: "registry:ui", dependencies: ["react-day-picker", 3] },
      { name: "theme", type: "registry:style" },
      { name: "x", description: "a".repeat(1000), files: ["LICENSE.md", "x.tsx"] },
    ]);
    expect(items.map((i) => i.name)).toEqual(["button-demo", "date-picker", "theme", "x"]);
    const [demo, picker, theme, x] = items;
    expect(demo).toMatchObject({ role: "demo", componentType: "button", fileCount: 1 });
    expect(picker).toMatchObject({
      role: "ui",
      componentType: "date-picker",
      dependencies: ["react-day-picker"],
    });
    expect(theme).toMatchObject({ role: "style", componentType: "other" });
    expect(x?.description).toHaveLength(400);
    expect(x?.licenceFile).toBe(true);
  });
});

describe("registryIndexCandidates", () => {
  test("plain template", () => {
    expect(registryIndexCandidates({ urlTemplate: "https://a.dev/r/{name}.json" })).toEqual([
      "https://a.dev/r/registry.json",
      "https://a.dev/r/index.json",
    ]);
  });
  test("style template expands styles; explicit index first; deduped", () => {
    const c = registryIndexCandidates({
      urlTemplate: "https://a.dev/r/{style}/{name}.json",
      indexUrl: "https://a.dev/r/new-york-v4/registry.json",
    });
    expect(c[0]).toBe("https://a.dev/r/new-york-v4/registry.json");
    expect(new Set(c).size).toBe(c.length);
    expect(c).toContain("https://a.dev/r/default/index.json");
  });
  test("no template", () => {
    expect(registryIndexCandidates({ urlTemplate: null })).toEqual([]);
  });
});

describe("isIngestable", () => {
  test("unavailable registries are skipped unless featured", () => {
    const down = { status: "unavailable", score: null, hidden: false, checkedAt: null };
    expect(isIngestable(baseLib({ featured: false, health: down }))).toBe(false);
    expect(isIngestable(baseLib({ featured: true, health: down }))).toBe(true);
    expect(isIngestable(baseLib({ adapter: "npm" }))).toBe(false);
  });
});

describe("licence-derived fields", () => {
  test("isPreviewable", () => {
    expect(isPreviewable({ licenceClass: "osi", framework: "react", adapter: "registry" })).toBe(
      true,
    );
    expect(isPreviewable({ licenceClass: "allowlisted", framework: "react", adapter: "npm" })).toBe(
      true,
    );
    expect(isPreviewable({ licenceClass: "osi", framework: "html", adapter: "html" })).toBe(true);
    expect(isPreviewable({ licenceClass: "allowlisted", framework: "vue", adapter: "html" })).toBe(
      false,
    );
    expect(isPreviewable({ licenceClass: "other", framework: "react", adapter: "registry" })).toBe(
      false,
    );
  });
  test("guessPricing", () => {
    expect(guessPricing({ description: "Premium blocks", adapter: "registry" })).toBe("freemium");
    expect(guessPricing({ description: "", adapter: "registry" })).toBe("free");
    expect(guessPricing({ description: "", adapter: "npm", licenceClass: "osi" })).toBe("free");
    expect(guessPricing({ description: "", adapter: "index-only" })).toBe("unknown");
  });
});

describe("computeRankingScore", () => {
  const now = new Date("2026-12-01T00:00:00Z");
  test("zero input is zero", () => {
    expect(computeRankingScore({ now })).toBe(0);
  });
  test("is monotonic in stars and rewards recency", () => {
    const a = computeRankingScore({ stars: 100, now });
    const b = computeRankingScore({ stars: 10_000, now });
    expect(b).toBeGreaterThan(a);
    const fresh = computeRankingScore({ stars: 100, pushedAt: "2026-11-20T00:00:00Z", now });
    const stale = computeRankingScore({ stars: 100, pushedAt: "2020-01-01T00:00:00Z", now });
    expect(fresh - stale).toBe(10);
  });
  test("archived is penalised and clamped at 0", () => {
    expect(computeRankingScore({ stars: 10, archived: true, now })).toBe(0);
  });
  test("index score is clamped to 0..100", () => {
    expect(computeRankingScore({ indexScore: 500, now })).toBe(50);
  });
});

describe("installCommand", () => {
  test("registry variants", () => {
    expect(installCommand(baseLib({ slug: "shadcn" }), "button")).toBe(
      "npx shadcn@latest add button",
    );
    expect(installCommand(baseLib(), "marquee")).toBe("npx shadcn@latest add @magicui/marquee");
    expect(
      installCommand(
        baseLib({
          namespace: null,
          urlTemplate: "https://x.dev/r/{style}/{name}.json",
          style: "default",
        }),
        "card",
      ),
    ).toBe("npx shadcn@latest add https://x.dev/r/default/card.json");
  });
  test("npm and others", () => {
    expect(installCommand(baseLib({ adapter: "npm", package: "@mui/material" }), "button")).toBe(
      "npm install @mui/material",
    );
    expect(installCommand(baseLib({ adapter: "html" }), "button")).toBeNull();
  });
});

describe("row mapping", () => {
  test("toLibraryRow resolves adapter, licence defaults and dates", () => {
    const row = toLibraryRow(
      baseLib({
        adapter: "pending-source",
        licence: "MIT",
        licenceClass: "osi",
        github: {
          repo: "magicuidesign/magicui",
          stars: 20_000,
          pushedAt: "2026-11-30T00:00:00Z",
          archived: false,
          owner: "magicuidesign",
        },
        itemCount: 12,
      }),
      new Date("2026-12-01T00:00:00Z"),
    );
    expect(row.adapter).toBe("index-only");
    expect(row.licenceName).toBe("MIT");
    expect(row.repo).toBe("magicuidesign/magicui");
    expect(row.pushedAt).toEqual(new Date("2026-11-30T00:00:00Z"));
    expect(row.itemCount).toBe(12);
    expect(row.rankingScore).toBeGreaterThan(0);
    expect(row).not.toHaveProperty("logoUrl");
  });
  test("toItemRows builds ids and dedupes", () => {
    const items = normalizeItems([{ name: "marquee" }, { name: "globe" }]);
    const rows = toItemRows(baseLib(), [...items, ...items]);
    expect(rows.map((r) => r.id)).toEqual(["magicui/marquee", "magicui/globe"]);
    expect(rows[0]).toMatchObject({
      librarySlug: "magicui",
      componentType: "marquee",
      installCmd: "npx shadcn@latest add @magicui/marquee",
    });
  });
  test("finalAdapter", () => {
    expect(finalAdapter("pending-source")).toBe("index-only");
    expect(finalAdapter("npm")).toBe("npm");
  });
});

describe("repoCandidates", () => {
  test("prefers repos resembling the slug and skips noise", () => {
    const html = `
      <a href="https://github.com/vercel/next.js">next</a>
      <a href="https://github.com/someone/unrelated">x</a>
      <a href="https://github.com/acme/magicui-components.git">repo</a>
      <img src="https://github.com/acme/logo.png">`;
    expect(repoCandidates(html, "magicui")).toEqual([
      "acme/magicui-components",
      "someone/unrelated",
    ]);
  });
});
