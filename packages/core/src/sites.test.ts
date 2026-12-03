import { describe, expect, it } from "bun:test";
import {
  boxToPixels,
  buildPartPrompt,
  builtWithClaimSchema,
  componentTypeSchema,
  liveMatches,
  normalizeBox,
  partBoxSchema,
  siteCategoryLabel,
} from "./sites.ts";

describe("built-with claims", () => {
  it("requires a source for confirmed and likely claims", () => {
    expect(
      builtWithClaimSchema.safeParse({ name: "@grafana/ui", tag: "confirmed", url: null }).success,
    ).toBe(false);
    expect(builtWithClaimSchema.safeParse({ name: "Radix UI", tag: "likely" }).success).toBe(false);
    expect(builtWithClaimSchema.safeParse({ name: "In house", tag: "own" }).success).toBe(true);
    expect(
      builtWithClaimSchema.safeParse({
        name: "@grafana/ui",
        tag: "confirmed",
        url: "https://github.com/grafana/grafana",
      }).success,
    ).toBe(true);
  });

  it("only accepts https sources", () => {
    expect(
      builtWithClaimSchema.safeParse({ name: "x", tag: "likely", url: "http://example.com" })
        .success,
    ).toBe(false);
  });
});

describe("boxes", () => {
  it("rejects boxes that leave the image", () => {
    expect(partBoxSchema.safeParse({ x: 0.5, y: 0.5, w: 0.6, h: 0.1 }).success).toBe(false);
    expect(partBoxSchema.safeParse({ x: 0.5, y: 0.5, w: 0, h: 0.1 }).success).toBe(false);
    expect(partBoxSchema.safeParse({ x: 0, y: 0, w: 1, h: 1 }).success).toBe(true);
  });

  it("normalises to four decimals inside the image", () => {
    expect(normalizeBox({ x: -0.1, y: 0.123456, w: 1.4, h: 0.5 })).toEqual({
      x: 0,
      y: 0.1235,
      w: 1,
      h: 0.5,
    });
  });

  it("maps to pixels without leaving the image", () => {
    expect(boxToPixels({ x: 0.5, y: 0.25, w: 0.25, h: 0.5 }, 1440, 900)).toEqual({
      left: 720,
      top: 225,
      width: 360,
      height: 450,
    });
    expect(boxToPixels({ x: 1, y: 1, w: 0, h: 0 }, 100, 100)).toEqual({
      left: 99,
      top: 99,
      width: 1,
      height: 1,
    });
  });
});

describe("liveMatches", () => {
  it("drops gone previews and keeps the best three", () => {
    const matches = [
      { id: "a/x", score: 0.2 },
      { id: "b/x", score: 0.9 },
      { id: "gone/x", score: 0.95 },
      { id: "c/x", score: 0.5 },
      { id: "d/x", score: 0.4 },
    ];
    expect(liveMatches(matches, (id) => !id.startsWith("gone")).map((m) => m.id)).toEqual([
      "b/x",
      "c/x",
      "d/x",
    ]);
  });
});

describe("component types", () => {
  it("only accepts core taxonomy types", () => {
    expect(componentTypeSchema.safeParse("date-picker").success).toBe(true);
    expect(componentTypeSchema.safeParse("breadcrumbs").success).toBe(false);
  });

  it("labels categories", () => {
    expect(siteCategoryLabel("developer-tools")).toBe("Developer tools");
    expect(siteCategoryLabel("unknown-thing")).toBe("Unknown thing");
  });
});

describe("buildPartPrompt", () => {
  const base = {
    site: "Grafana",
    siteUrl: "https://play.grafana.org",
    label: "Time range picker",
    componentType: "date-picker",
    notes: "Dark, compact, 32px tall trigger with a clock icon.",
    builtWith: {
      name: "@grafana/ui TimeRangePicker",
      tag: "confirmed" as const,
      url: "https://github.com/grafana/grafana",
      note: null,
    },
    matches: [
      {
        library: "MUI",
        title: "Date picker",
        install: "npm i @mui/x-date-pickers",
        licence: "MIT",
      },
      { library: "Mantine", title: "Date picker", install: null, licence: "MIT" },
    ],
    kesaiUrl: "https://kesai.dev/sites/grafana?part=dashboard/time-range",
  };

  it("names the part, the closest library with its install command, and the style", () => {
    const prompt = buildPartPrompt(base);
    expect(prompt).toContain(
      'Build a date picker component like the "Time range picker" in Grafana',
    );
    expect(prompt).toContain("Start from MUI Date picker (MIT).");
    expect(prompt).toContain("Install: npm i @mui/x-date-pickers");
    expect(prompt).toContain("Alternatives if it does not fit: Mantine Date picker.");
    expect(prompt).toContain("Visible style: Dark, compact");
    expect(prompt).toContain("builds it with @grafana/ui TimeRangePicker (confirmed,");
    expect(prompt).toContain("Reference: https://kesai.dev/sites/grafana");
  });

  it("still makes sense without matches or claims", () => {
    const prompt = buildPartPrompt({ ...base, matches: [], builtWith: null, notes: null });
    expect(prompt).not.toContain("Start from");
    expect(prompt).not.toContain("builds it with");
    expect(prompt).toContain("Keep it accessible");
  });

  it("uses an before vowels and reads well for plural type names", () => {
    expect(buildPartPrompt({ ...base, componentType: "accordion" })).toContain(
      "Build an accordion component",
    );
    expect(buildPartPrompt({ ...base, componentType: "tabs" })).toContain("Build a tabs component");
  });
});

describe("screen patterns", () => {
  it("resolves canonical slugs, aliases and the brief's spellings", async () => {
    const { resolvePattern } = await import("./sites.ts");
    expect(resolvePattern("dashboard")).toBe("dashboard");
    expect(resolvePattern("table/list")).toBe("table");
    expect(resolvePattern("Command palette")).toBe("search");
    expect(resolvePattern("editor/canvas")).toBe("editor");
    expect(resolvePattern("calendar/scheduling")).toBe("calendar");
    expect(resolvePattern("landing-hero")).toBe("landing");
    expect(resolvePattern("empty state")).toBe("empty-state");
    expect(resolvePattern("Settings")).toBe("settings");
    expect(resolvePattern("tables")).toBe("table");
    expect(resolvePattern("spaceship")).toBeNull();
    expect(resolvePattern("")).toBeNull();
  });

  it("rejects generic praise in why-it-works notes", async () => {
    const { whyNoteSchema } = await import("./sites.ts");
    expect(whyNoteSchema.safeParse("A clean, modern layout that feels intuitive.").success).toBe(
      false,
    );
    expect(
      whyNoteSchema.safeParse("Filters sit directly above the table they filter.").success,
    ).toBe(true);
    expect(whyNoteSchema.safeParse("Too short.").success).toBe(false);
  });
});
