// find_references end to end (Hono + Streamable HTTP, in-memory catalog and sites), plus the
// pure picker: approved screens only, diverse picks, filters with an honest note, dark images.
import { describe, expect, test } from "bun:test";
import type { ScreenSpecs } from "@cc/core/sites";
import { createApp } from "./app.ts";
import { MAX_LIMIT, pickReferences } from "./references.ts";
import {
  createMemorySites,
  emptySites,
  type MemorySitesData,
  type SitesProvider,
} from "./sites.ts";
import { fakeFetch, fixtureCatalog, TEST_ENV } from "./testing.ts";

type Screen = MemorySitesData["screens"][number];
type Reference = NonNullable<Screen["reference"]>;

const specs = (accent: string, font: string, radius: number): ScreenSpecs => ({
  typeSizes: [14, 12, 20],
  fonts: [font],
  spacing: [4, 8, 16],
  grid: 4,
  radius: [radius],
  accentCount: 1,
  accents: [accent],
  controlHeight: 32,
  palette: { background: "#ffffff", text: "#111111", accent },
  method: {
    typeSizes: "dom",
    fonts: "dom",
    spacing: "dom",
    grid: "dom",
    radius: "dom",
    accentCount: "dom",
    controlHeight: "dom",
    palette: "dom",
  },
});

const reference = (over: Partial<Reference> = {}): Reference => ({
  status: "approved",
  patterns: ["dashboard"],
  mode: "platform",
  density: "dense",
  themes: ["light"],
  why: [
    "One accent colour is reserved for the selected time range.",
    "Numbers use tabular figures and sit right-aligned in their column.",
  ],
  specs: specs("#3d71d9", "Inter", 2),
  ...over,
});

const screen = (siteSlug: string, slug: string, ref?: Reference, dark = false): Screen => ({
  id: `${siteSlug}/${slug}`,
  siteSlug,
  slug,
  title: slug.replace(/-/g, " "),
  imageLight: `sites/${siteSlug}/${slug}-light-abc.webp`,
  imageDark: dark ? `sites/${siteSlug}/${slug}-dark-abc.webp` : null,
  sourceUrl: `https://${siteSlug}.example/${slug}`,
  capturedAt: "2026-12-01T00:00:00.000Z",
  ...(ref ? { reference: ref } : {}),
});

const site = (
  slug: string,
  position: number,
  extra: Partial<MemorySitesData["sites"][0]> = {},
) => ({
  slug,
  name: slug.charAt(0).toUpperCase() + slug.slice(1),
  url: `https://${slug}.example`,
  category: "analytics",
  summary: "A product used as a fixture.",
  ossAlternativeTo: null,
  builtWith: [],
  position,
  ...extra,
});

function fixture(): SitesProvider {
  return createMemorySites({
    sites: [
      site("grafana", 10, {
        category: "observability",
        builtWith: [
          {
            name: "@grafana/ui",
            tag: "confirmed",
            url: "https://github.com/grafana/grafana",
            note: null,
          },
        ],
      }),
      site("plausible", 20),
      site("umami", 30),
      site("gov", 40, { category: "government" }),
      site("gone", 50, { archived: true }),
    ],
    screens: [
      // Three dashboards from one product: diversity should take one, not all three.
      screen("grafana", "dashboard", reference(), true),
      screen("grafana", "explore", reference()),
      screen("grafana", "alerts", reference()),
      screen(
        "plausible",
        "dashboard",
        reference({
          patterns: ["analytics", "dashboard"],
          density: "balanced",
          themes: ["light", "dark"],
          specs: specs("#4f39f6", "system-ui", 6),
        }),
        true,
      ),
      screen(
        "umami",
        "overview",
        reference({
          patterns: ["dashboard"],
          density: "airy",
          mode: "website",
          specs: specs("#147af3", "Inter", 8),
        }),
      ),
      screen("gov", "start", reference({ patterns: ["form"], mode: "website", density: "airy" })),
      screen("gov", "draft", reference({ status: "draft" })),
      screen("gov", "hidden", reference({ status: "hidden" })),
      screen("gov", "untagged"),
      screen("gone", "dashboard", reference()),
    ],
    parts: [
      {
        id: "grafana/dashboard/time-range",
        siteSlug: "grafana",
        screenSlug: "dashboard",
        slug: "time-range",
        label: "Time range picker",
        componentType: "date-picker",
        builtWith: null,
        notes: null,
        matches: [
          { id: "mui/dialog", score: 0.9 },
          { id: "shadcn/dialog", score: 0.8 },
        ],
        crop: "sites/grafana/dashboard-time-range-crop-light-abc.webp",
        cropDark: "sites/grafana/dashboard-time-range-crop-dark-abc.webp",
        status: "approved",
      },
      {
        id: "grafana/dashboard/draft-part",
        siteSlug: "grafana",
        screenSlug: "dashboard",
        slug: "draft-part",
        label: "Draft part",
        componentType: "dialog",
        builtWith: null,
        notes: null,
        matches: [{ id: "shadcn/dialog", score: 1 }],
        crop: "sites/grafana/x.webp",
        status: "draft",
      },
    ],
  });
}

const ACCEPT = "application/json, text/event-stream";

function setup(sites: () => SitesProvider = fixture) {
  const app = createApp({
    catalog: () => fixtureCatalog(),
    sites: () => sites(),
    fetch: fakeFetch().fetch,
  });
  let id = 1;
  const rpc = async (method: string, params: Record<string, unknown>) => {
    const res = await app.request(
      "/mcp",
      {
        method: "POST",
        headers: { "content-type": "application/json", accept: ACCEPT },
        body: JSON.stringify({ jsonrpc: "2.0", id: id++, method, params }),
      },
      TEST_ENV,
    );
    expect(res.status).toBe(200);
    // biome-ignore lint/suspicious/noExplicitAny: JSON-RPC result.
    return ((await res.json()) as any).result;
  };
  const call = (args: Record<string, unknown>) =>
    rpc("tools/call", { name: "find_references", arguments: args });
  return { rpc, call };
}

const slugs = (refs: { site: string; screen: string }[]) =>
  refs.map((r) => `${r.site}/${r.screen}`);

describe("find_references", () => {
  test("returns approved screens of live sites, one per product first", async () => {
    const { call } = setup();
    const res = await call({ pattern: "dashboard" });
    const refs = res.structuredContent.references;
    expect(refs).toHaveLength(4);
    // Every product appears before any product repeats; drafts, hidden and archived never do.
    expect(new Set(refs.slice(0, 3).map((r: { site: string }) => r.site)).size).toBe(3);
    for (const id of slugs(refs)) {
      expect(["gov/draft", "gov/hidden", "gov/untagged", "gone/dashboard"]).not.toContain(id);
    }
    expect(res.structuredContent.usage).toContain("Don't ship these screenshots");
  });

  test("gives absolute images, notes, specs and matched components in the contract shape", async () => {
    const { call } = setup();
    const res = await call({ pattern: "dashboard", density: "dense", limit: 1 });
    const [ref] = res.structuredContent.references;
    expect(ref).toMatchObject({
      site: "grafana",
      siteName: "Grafana",
      screen: "dashboard",
      pattern: "dashboard",
      imageUrl: "https://previews.test/sites/grafana/dashboard-light-abc.webp",
      sourceUrl: "https://grafana.example/dashboard",
      builtWith: ["@grafana/ui (confirmed)"],
    });
    expect(ref.whyItWorks).toHaveLength(2);
    expect(ref.specs).toMatchObject({
      typeSizes: [14, 12, 20],
      spacing: [4, 8, 16],
      radius: [2],
      accentCount: 1,
      density: "dense",
      measured: "dom",
    });
    expect(ref.digest).toContain("on a 4px grid");
    expect(ref.partCrops).toEqual([
      {
        label: "Time range picker",
        type: "date-picker",
        imageUrl: "https://previews.test/sites/grafana/dashboard-time-range-crop-light-abc.webp",
      },
    ]);
    // Only the approved part's top match; drafts don't leak components either.
    expect(ref.components).toEqual([
      {
        library: "mui",
        item: "dialog",
        title: expect.any(String),
        installCmd: "npm i @mui/material",
        url: "https://kesai.test/c/mui/dialog",
      },
    ]);
  });

  test("dark theme returns dark screenshots and crops", async () => {
    const { call } = setup();
    const res = await call({ pattern: "dashboard", theme: "dark" });
    const refs = res.structuredContent.references;
    const exact = refs.filter((r: { relaxed?: boolean }) => !r.relaxed);
    expect(slugs(exact).sort()).toEqual(["grafana/dashboard", "plausible/dashboard"].sort());
    const grafana = refs.find((r: { site: string }) => r.site === "grafana");
    expect(grafana.theme).toBe("dark");
    expect(grafana.imageUrl).toContain("-dark-");
    expect(grafana.partCrops[0].imageUrl).toContain("crop-dark");
    expect(res.structuredContent.note).toContain("theme=dark");
  });

  test("filters first, then fills with relaxed picks and says so", async () => {
    const { call } = setup();
    const res = await call({ pattern: "dashboard", mode: "website" });
    const [first, ...rest] = res.structuredContent.references;
    expect(first.site).toBe("umami");
    expect(first.relaxed).toBeUndefined();
    expect(rest.every((r: { relaxed?: boolean }) => r.relaxed)).toBe(true);
    expect(res.structuredContent.note).toContain("1 of 4 match mode=website");
  });

  test("accepts aliases and rejects unknown patterns with the list", async () => {
    const { call } = setup();
    const alias = await call({ pattern: "Web analytics" });
    expect(alias.structuredContent.references[0].site).toBe("plausible");
    const bad = await call({ pattern: "spaceship" });
    expect(bad.isError).toBe(true);
    expect(bad.content[0].text).toContain("dashboard, analytics, table");
    const tooMany = await call({ pattern: "dashboard", limit: MAX_LIMIT + 1 });
    expect(tooMany.isError ?? Boolean(tooMany.error)).toBe(true);
  });

  test("says when a pattern has no references yet", async () => {
    const { call } = setup();
    const res = await call({ pattern: "chat" });
    expect(res.structuredContent.references).toEqual([]);
    expect(res.structuredContent.note).toContain("No approved chat references yet");
  });

  test("works without a database", async () => {
    const { call } = setup(() => emptySites);
    const res = await call({ pattern: "dashboard" });
    expect(res.structuredContent.dbConfigured).toBe(false);
    expect(res.structuredContent.references).toEqual([]);
  });

  test("the resource lists patterns that have references and reads one", async () => {
    const { rpc } = setup();
    const list = await rpc("resources/list", {});
    const uris = list.resources.map((r: { uri: string }) => r.uri);
    expect(uris).toContain("kesai://references/dashboard");
    expect(uris).toContain("kesai://references/form");
    expect(uris).not.toContain("kesai://references/chat");
    const read = await rpc("resources/read", { uri: "kesai://references/dashboard" });
    const data = JSON.parse(read.contents[0].text);
    expect(data.pattern).toBe("dashboard");
    expect(data.references.length).toBeGreaterThan(0);
  });
});

describe("pickReferences", () => {
  test("is deterministic and never repeats a product while another is left", async () => {
    const all = await fixture().listReferences();
    const a = pickReferences(all, { pattern: "dashboard", limit: 3 });
    const b = pickReferences(all, { pattern: "dashboard", limit: 3 });
    expect(a.map((p) => p.record.screen.id)).toEqual(b.map((p) => p.record.screen.id));
    expect(new Set(a.map((p) => p.record.site.slug)).size).toBe(3);
  });
});
