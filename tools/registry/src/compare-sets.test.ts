import { describe, expect, test } from "bun:test";
import type { Adapter } from "@cc/core/types";
import {
  buildCompareSets,
  canonicalScore,
  type LibraryRank,
  type PreviewCandidate,
} from "./compare-sets.ts";

const preview = (
  librarySlug: string,
  itemName: string,
  componentType: string,
  adapter: Adapter = "registry",
  role: string | null = "demo",
): PreviewCandidate => ({
  id: `${librarySlug}/${itemName}`,
  librarySlug,
  itemName,
  componentType,
  role,
  adapter,
});

const rank = (slug: string, rankingScore = 0, featured = false): [string, LibraryRank] => [
  slug,
  { slug, name: slug.toUpperCase(), featured, rankingScore },
];

describe("canonicalScore", () => {
  test("demo role, exact type name, then -demo suffix", () => {
    const exact = canonicalScore({ itemName: "button-demo", role: "demo" }, "button");
    const suffixed = canonicalScore({ itemName: "shiny-button-demo", role: "demo" }, "button");
    const other = canonicalScore({ itemName: "fancy-button", role: "demo" }, "button");
    const nonDemo = canonicalScore({ itemName: "button", role: "ui" }, "button");
    expect(exact).toBeLessThan(suffixed);
    expect(suffixed).toBeLessThan(other);
    expect(other).toBeLessThan(nonDemo);
  });
});

describe("buildCompareSets", () => {
  test("requires the minimum number of libraries", () => {
    const sets = buildCompareSets(
      ["a", "b", "c"].map((s) => preview(s, "button-demo", "button")),
      new Map(),
    );
    expect(sets).toEqual([]);
  });

  test("picks one canonical entry per library, ordered featured → score → name", () => {
    const previews = [
      preview("a", "fancy-button", "button"),
      preview("a", "button-demo", "button"),
      preview("b", "button-demo", "button"),
      preview("c", "button-demo", "button"),
      preview("d", "button-demo", "button"),
      preview("d", "dialog-demo", "dialog"), // only one library → no dialog set
      preview("e", "whatever", "not-a-type"),
    ];
    const libs = new Map([rank("a", 1), rank("b", 50), rank("c", 10, true), rank("d", 50)]);
    const [set, ...rest] = buildCompareSets(previews, libs);
    expect(rest).toEqual([]);
    expect(set).toMatchObject({
      type: "button",
      label: "Button",
      entryIds: ["c/button-demo", "b/button-demo", "d/button-demo", "a/button-demo"],
      adapters: ["registry"],
      libraryCount: 4,
      available: 4,
    });
  });

  test("caps entries and reserves slots for npm/html/source", () => {
    const previews: PreviewCandidate[] = [];
    const libs = new Map<string, LibraryRank>();
    for (let i = 0; i < 20; i++) {
      const slug = `reg${String(i).padStart(2, "0")}`;
      previews.push(preview(slug, "card-demo", "card"));
      libs.set(...rank(slug, 100 - i));
    }
    for (const [slug, adapter] of [
      ["npm1", "npm"],
      ["npm2", "npm"],
      ["html1", "html"],
    ] as const) {
      previews.push(preview(slug, "card-demo", "card", adapter));
      libs.set(...rank(slug, 0));
    }
    const [set] = buildCompareSets(previews, libs);
    expect(set?.entryIds).toHaveLength(16);
    expect(set?.available).toBe(23);
    expect(set?.entryIds).toEqual(
      expect.arrayContaining(["npm1/card-demo", "npm2/card-demo", "html1/card-demo"]),
    );
    expect(set?.adapters.sort()).toEqual(["html", "npm", "registry"]);
    // Highest-ranked registries fill the remaining 13 slots, in rank order.
    expect(set?.entryIds.slice(0, 3)).toEqual([
      "reg00/card-demo",
      "reg01/card-demo",
      "reg02/card-demo",
    ]);
    expect(set?.entryIds).not.toContain("reg13/card-demo");
  });

  test("sorts sets by size then type", () => {
    const previews = [
      ...["a", "b", "c", "d", "e"].map((s) => preview(s, "tabs-demo", "tabs")),
      ...["a", "b", "c", "d"].map((s) => preview(s, "badge-demo", "badge")),
      ...["a", "b", "c", "d"].map((s) => preview(s, "avatar-demo", "avatar")),
    ];
    expect(buildCompareSets(previews, new Map()).map((s) => s.type)).toEqual([
      "tabs",
      "avatar",
      "badge",
    ]);
  });

  test("skips pure icon packs, standalone icons, and dialog video lightboxes", () => {
    const previews = [
      preview("shadcn", "chart-demo", "chart"),
      preview("evilcharts", "area-chart", "chart"),
      preview("panelo", "pie-chart", "chart"),
      preview("bklit", "bar-chart", "chart"),
      preview("lucide-animated", "chart-bar-decreasing", "chart"),
      preview("coolicons", "chart-area", "chart"),
      preview("animateicons", "hu-chart-line", "chart"),
      preview("logoforge", "chartjs", "chart"),
      preview("animate-ui", "icons-chart-bar", "chart"),
    ];
    const [chartSet] = buildCompareSets(previews, new Map());
    expect(chartSet?.entryIds).toEqual([
      "bklit/bar-chart",
      "evilcharts/area-chart",
      "panelo/pie-chart",
      "shadcn/chart-demo",
    ]);
  });
});
