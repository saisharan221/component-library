// MCP site tools end to end: real Hono routing and Streamable HTTP transport, in-memory catalog
// and sites, so visibility rules (approved only, archived hidden) are tested through the wire.
import { describe, expect, test } from "bun:test";
import { createApp } from "./app.ts";
import { createMemorySites, emptySites, findPart, type PartRecord, partUrl } from "./sites.ts";
import { fakeFetch, fixtureCatalog, TEST_ENV } from "./testing.ts";

const part = (
  id: string,
  extra: Partial<PartRecord> & { status: "draft" | "approved" | "hidden" },
): PartRecord & { status: "draft" | "approved" | "hidden" } => {
  const [siteSlug = "", screenSlug = "", slug = ""] = id.split("/");
  return {
    id,
    siteSlug,
    screenSlug,
    slug,
    label: slug,
    componentType: "dialog",
    builtWith: null,
    notes: null,
    matches: [],
    ...extra,
  };
};

export function fixtureSites() {
  return createMemorySites({
    sites: [
      {
        slug: "grafana",
        name: "Grafana",
        url: "https://play.grafana.org",
        category: "observability",
        summary: "Open-source dashboards.",
        ossAlternativeTo: "Datadog",
        builtWith: [
          {
            name: "@grafana/ui",
            tag: "confirmed",
            url: "https://github.com/grafana/grafana",
            note: null,
          },
        ],
      },
      {
        slug: "gone",
        name: "Taken down",
        url: "https://gone.example",
        category: "social",
        summary: "Archived after a takedown request.",
        ossAlternativeTo: null,
        builtWith: [],
        archived: true,
      },
    ],
    screens: [
      {
        id: "grafana/dashboard",
        siteSlug: "grafana",
        slug: "dashboard",
        title: "Dashboard",
        imageLight: "sites/grafana/dashboard-light-abc.webp",
        imageDark: null,
        sourceUrl: "https://play.grafana.org/d/x",
        capturedAt: "2026-12-01T00:00:00.000Z",
      },
    ],
    parts: [
      part("grafana/dashboard/settings", {
        status: "approved",
        label: "Settings dialog",
        componentType: "dialog",
        crop: "sites/grafana/dashboard-settings-crop-light-abc.webp",
        notes: "Dark modal with a footer bar.",
        builtWith: {
          name: "@grafana/ui Modal",
          tag: "confirmed",
          url: "https://github.com/grafana/grafana/blob/main/packages/grafana-ui/src/components/Modal/Modal.tsx",
          note: null,
        },
        matches: [
          { id: "mui/dialog", score: 0.9 },
          { id: "deleted/dialog", score: 0.95 },
          { id: "shadcn/dialog", score: 0.8 },
        ],
      }),
      part("grafana/dashboard/draft-thing", { status: "draft", label: "Draft thing" }),
      part("grafana/dashboard/weak", { status: "hidden", label: "Weak match" }),
      part("gone/home/dialog", { status: "approved", matches: [{ id: "mui/dialog", score: 1 }] }),
    ],
  });
}

const ACCEPT = "application/json, text/event-stream";

function setup(sites = fixtureSites) {
  const app = createApp({
    catalog: () => fixtureCatalog(),
    sites: () => sites(),
    fetch: fakeFetch().fetch,
  });
  let id = 1;
  return async (name: string, args: Record<string, unknown> = {}) => {
    const res = await app.request(
      "/mcp",
      {
        method: "POST",
        headers: { "content-type": "application/json", accept: ACCEPT },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: id++,
          method: "tools/call",
          params: { name, arguments: args },
        }),
      },
      TEST_ENV,
    );
    expect(res.status).toBe(200);
    // biome-ignore lint/suspicious/noExplicitAny: structured tool output.
    const body = (await res.json()) as any;
    return body.result as {
      isError?: boolean;
      content: { text: string }[];
      // biome-ignore lint/suspicious/noExplicitAny: structured tool output.
      structuredContent?: any;
    };
  };
}

describe("get_site", () => {
  test("lists live sites only", async () => {
    const call = setup();
    const res = await call("get_site");
    expect(res.structuredContent.sites.map((s: { slug: string }) => s.slug)).toEqual(["grafana"]);
    expect(res.structuredContent.sites[0].kesaiUrl).toBe("https://kesai.test/sites/grafana");
  });

  test("returns approved parts with live matches, evidence and credit", async () => {
    const call = setup();
    const res = await call("get_site", { slug: "grafana" });
    const data = res.structuredContent;
    expect(data.parts.map((p: { label: string }) => p.label)).toEqual(["Settings dialog"]);
    const [settings] = data.parts;
    expect(settings.matches.map((m: { id: string }) => m.id)).toEqual([
      "mui/dialog",
      "shadcn/dialog",
    ]);
    expect(settings.matches[0]).toMatchObject({
      library: "MUI",
      installCmd: "npm i @mui/material",
      kesaiUrl: "https://kesai.test/c/mui/dialog",
    });
    expect(settings.builtWith).toMatchObject({ name: "@grafana/ui Modal", evidence: "Confirmed" });
    expect(settings.kesaiUrl).toBe("https://kesai.test/sites/grafana?part=dashboard%2Fsettings");
    expect(data.screens[0].image).toBe(
      "https://previews.test/sites/grafana/dashboard-light-abc.webp",
    );
    expect(data.credit).toContain("https://play.grafana.org");
    expect(settings.image).toBe(
      "https://previews.test/sites/grafana/dashboard-settings-crop-light-abc.webp",
    );
    expect(res.content[0]?.text).toContain("**Settings dialog**");
  });

  test("hides archived sites and errors on unknown ones", async () => {
    const call = setup();
    const gone = await call("get_site", { slug: "gone" });
    expect(gone.isError).toBe(true);
    const bad = await call("get_site", { slug: "Not A Slug" });
    expect(bad.isError).toBe(true);
  });
});

describe("find_components_like", () => {
  test("site + part returns matches and a ready prompt", async () => {
    const call = setup();
    const res = await call("find_components_like", { site: "grafana", part: "settings dialog" });
    const [view] = res.structuredContent.parts;
    expect(view.matches[0].id).toBe("mui/dialog");
    expect(view.prompt).toContain('Build a dialog component like the "Settings dialog" in Grafana');
    expect(view.prompt).toContain("Install: npm i @mui/material");
    expect(res.content[0]?.text).toContain("Prompt:");
  });

  test("type finds parts across live sites only", async () => {
    const call = setup();
    const res = await call("find_components_like", { type: "Dialog" });
    expect(res.structuredContent.type).toBe("dialog");
    expect(res.structuredContent.parts.map((p: { id: string }) => p.id)).toEqual([
      "grafana/dashboard/settings",
    ]);
  });

  test("explains what is missing instead of guessing", async () => {
    const call = setup();
    expect((await call("find_components_like", {})).isError).toBe(true);
    const unknown = await call("find_components_like", { site: "grafana", part: "nope" });
    expect(unknown.isError).toBe(true);
    expect(unknown.content[0]?.text).toContain("dashboard/settings");
    const none = await call("find_components_like", { type: "kanban" });
    expect(none.content[0]?.text).toContain("No site part of type `kanban`");
  });

  test("says so when no database is configured", async () => {
    const call = setup(() => emptySites);
    const res = await call("find_components_like", { type: "dialog" });
    expect(res.structuredContent.dbConfigured).toBe(false);
  });
});

describe("helpers", () => {
  const parts = [
    part("s/home/time-range", { status: "approved", label: "Time range picker" }),
    part("s/home/menu", { status: "approved", label: "Side menu" }),
  ];
  test("findPart accepts screen/part, slug or label words", () => {
    expect(findPart(parts, "home/menu")?.slug).toBe("menu");
    expect(findPart(parts, "time-range")?.slug).toBe("time-range");
    expect(findPart(parts, "range picker")?.slug).toBe("time-range");
    expect(findPart(parts, "calendar")).toBeUndefined();
  });

  test("partUrl deep-links the part", () => {
    expect(partUrl("https://kesai.dev/", { siteSlug: "a", screenSlug: "b", slug: "c" })).toBe(
      "https://kesai.dev/sites/a?part=b%2Fc",
    );
  });
});
