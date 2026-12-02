// Deterministic fixtures + helpers for the MCP tests (not imported by the Worker entry).
import type { ComponentRecord, LibraryRecord } from "./data.ts";
import { EMPTY_FACTS } from "./data.ts";
import { createMemoryCatalog } from "./memory-catalog.ts";

export const PREVIEW_ORIGIN = "https://previews.test";
export const TEST_ENV = {
  SITE_NAME: "Kesai",
  SITE_URL: "https://kesai.test",
  PREVIEW_ORIGIN,
};

function lib(slug: string, name: string, extra: Partial<LibraryRecord> = {}): LibraryRecord {
  return {
    slug,
    name,
    description: `${name} components`,
    adapter: "npm",
    framework: "react",
    licence: "MIT",
    licenceClass: "osi",
    stars: 1000,
    itemCount: 10,
    previewCount: 0,
    featured: false,
    homepage: `https://${slug}.example`,
    repo: null,
    author: `${name} team`,
    archived: false,
    ...extra,
  };
}

function component(
  id: string,
  library: LibraryRecord,
  extra: Partial<ComponentRecord> & Pick<ComponentRecord, "componentType">,
): ComponentRecord {
  const slash = id.indexOf("/");
  const item = id.slice(slash + 1);
  return {
    id,
    lib: id.slice(0, slash),
    item,
    title: item,
    description: null,
    adapter: library.adapter,
    library: library.name,
    libraryStars: library.stars,
    framework: library.framework,
    featured: library.featured,
    licence: library.licence,
    licenceClass: library.licenceClass,
    author: library.author,
    homepage: library.homepage,
    sizeKB: null,
    sizeTotalKB: null,
    facts: { ...EMPTY_FACTS },
    installCmd: null,
    previewPath: `${id}/index.html`,
    sourceFile: `${id.slice(0, slash)}/src/${item}.json`,
    ...extra,
  };
}

const shadcn = lib("shadcn", "shadcn/ui", {
  adapter: "registry",
  featured: true,
  stars: 90000,
  itemCount: 60,
});
const mui = lib("mui", "MUI", { stars: 95000 });
const heroui = lib("heroui", "HeroUI", {
  licence: "Apache-2.0",
  framework: "react",
  stars: 25000,
});
const legacy = lib("legacy-kit", "Legacy Kit", {
  adapter: "html",
  framework: "vanilla",
  licence: "Licence not stated",
  licenceClass: "not-stated",
  stars: null,
});
const acme = lib("acme", "Acme 100%_UI", { framework: "vue", licenceClass: "other" });

export const LIBRARIES = [shadcn, mui, heroui, legacy, acme];

export const COMPONENTS: ComponentRecord[] = [
  component("shadcn/button", shadcn, {
    componentType: "button",
    title: "Button",
    sizeKB: 1.04,
    installCmd: "npx shadcn@latest add button",
    facts: { ...EMPTY_FACTS, primitives: ["Radix UI"], filesAdded: 1 },
  }),
  component("shadcn/dialog", shadcn, {
    componentType: "dialog",
    title: "Dialog",
    sizeKB: 4.2,
    installCmd: "npx shadcn@latest add dialog",
    facts: { ...EMPTY_FACTS, primitives: ["Radix UI"], packages: ["radix-ui"], filesAdded: 1 },
  }),
  component("mui/dialog", mui, {
    componentType: "dialog",
    title: "Alert dialog",
    sizeKB: 2,
    installCmd: "npm i @mui/material",
    facts: { ...EMPTY_FACTS, packages: ["@mui/material"], filesAdded: 1 },
  }),
  component("heroui/dialog", heroui, {
    componentType: "dialog",
    title: "Modal",
    sizeKB: 5,
    installCmd: "npm i @heroui/react",
    facts: { ...EMPTY_FACTS, primitives: ["React Aria"], engines: ["Motion"], filesAdded: 2 },
    // A poisoned row: absolute URL off the preview origin must never be fetched.
    sourceFile: "https://evil.example/heroui/dialog.json",
  }),
  component("mui/date-picker", mui, {
    componentType: "date-picker",
    title: "Date picker",
    sizeKB: null,
    installCmd: "npm i @mui/x-date-pickers",
    sourceFile: null,
  }),
  component("legacy-kit/modal", legacy, {
    componentType: "dialog",
    title: "Modal",
    sizeKB: 0.5,
    adapter: "html",
    sourceFile: "legacy-kit/src/modal.json",
  }),
  component("acme/menu & more", acme, {
    componentType: "menu",
    title: "Menu & more",
    sizeKB: 3,
    sourceFile: "../../escape.json",
  }),
];

export function fixtureCatalog() {
  return createMemoryCatalog({
    libraries: LIBRARIES,
    components: COMPONENTS,
    compareSets: [
      {
        type: "dialog",
        label: "Dialog",
        entryIds: ["mui/dialog", "shadcn/dialog", "heroui/dialog", "missing/gone"],
      },
    ],
    shortlists: [
      {
        slug: "team-picks",
        title: "Team picks",
        isPublic: true,
        previewIds: ["shadcn/button", "mui/dialog"],
      },
      { slug: "secret", title: "Secret list", isPublic: false, previewIds: ["heroui/dialog"] },
    ],
  });
}

export const SOURCE_FILES: Record<string, unknown> = {
  [`${PREVIEW_ORIGIN}/shadcn/src/button.json`]: {
    files: [{ path: "components/ui/button.tsx", content: "export function Button() {}\n" }],
  },
  [`${PREVIEW_ORIGIN}/shadcn/src/dialog.json`]: {
    files: [
      { path: "components/ui/dialog.tsx", content: "export function Dialog() {}" },
      { path: "lib/utils.ts", content: "export const cn = () => '';" },
    ],
  },
  [`${PREVIEW_ORIGIN}/legacy-kit/src/modal.json`]: {
    files: [{ path: "modal.html", content: "<div class='modal'></div>" }],
  },
};

/** A fake `fetch` serving SOURCE_FILES and recording every requested URL. */
export function fakeFetch() {
  const calls: string[] = [];
  const impl = (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    calls.push(url);
    const body = SOURCE_FILES[url];
    if (!body) return new Response("not found", { status: 404 });
    return new Response(JSON.stringify(body), {
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return { fetch: impl, calls };
}
