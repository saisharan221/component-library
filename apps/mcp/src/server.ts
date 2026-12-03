// The Kesai MCP server definition: read-only tools, resources and prompts over the Kesai component
// catalog, site teardowns (sites.ts) and the design workflow (design/). A fresh `McpServer` is built per HTTP request (see index.ts), so nothing here
// may hold request state at module scope.
import { ADAPTERS, bundleSource, type CreditInfo, LICENCE_CLASSES, typeLabel } from "@cc/core";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { CfWorkerJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/cfworker";
import { z } from "zod";
import {
  type CatalogProvider,
  type CompareRecord,
  type ComponentRecord,
  fetchSourceFiles,
  kesaiUrls,
  type LibraryRecord,
  parseComponentId,
  previewAssetUrl,
  type SourceFetchOptions,
  searchTokens,
  typeSlug,
} from "./data.ts";
import {
  DESIGN_INSTRUCTIONS,
  DESIGN_PROMPT_NAMES,
  DESIGN_RESOURCE_URIS,
  DESIGN_TOOL_NAMES,
  registerDesignTools,
} from "./design/tools.ts";
import type { SiteConfig } from "./env.ts";
import { REFERENCE_RESOURCE_URIS, REFERENCE_TOOL_NAMES, registerReferences } from "./references.ts";
import { emptySites, registerSiteTools, SITE_TOOL_NAMES, type SitesProvider } from "./sites.ts";

export const SERVER_VERSION = "0.1.0";

export const TOOL_NAMES = [
  "search_components",
  "compare_components",
  "get_component_source",
  "list_libraries",
  "get_library",
  "get_shortlist",
  ...SITE_TOOL_NAMES,
  ...REFERENCE_TOOL_NAMES,
  ...DESIGN_TOOL_NAMES,
] as const;

export const RESOURCE_URIS = [
  "kesai://types",
  "kesai://compare/{type}",
  "kesai://component/{lib}/{item}",
  ...REFERENCE_RESOURCE_URIS,
  ...DESIGN_RESOURCE_URIS,
] as const;

export const PROMPT_NAMES = ["pick_component", ...DESIGN_PROMPT_NAMES] as const;

export interface ServerDeps {
  catalog: CatalogProvider;
  /** Site teardowns (`get_site`, `find_components_like`); empty when not given. */
  sites?: SitesProvider;
  site: SiteConfig;
  /** Public URL of the design audit script (defaults to mcp.kesai.dev). */
  auditUrl?: string;
  /** Override `fetch` for source bundles (tests). */
  fetch?: SourceFetchOptions["fetch"];
}

const INSTRUCTIONS = `Kesai (kesai.dev) indexes open-source UI component libraries and measures every live preview (gzip size, primitives like Radix/React Aria, engines, packages, files added, licence).
Typical flow: compare_components for a component type → pick by constraints → get_component_source for the chosen id. Use search_components for free-text lookups, list_libraries/get_library to explore libraries, get_shortlist for a public shortlist slug. To build something like a real product's UI, use get_site / find_components_like. Always cite the kesaiUrl and keep the credit header when reusing source.`;

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true } as const;

// ---------------------------------------------------------------------------------------------
// Input schemas

const typeSchema = z
  .string()
  .min(1)
  .max(64)
  .describe("Component type slug, e.g. `date-picker`, `dialog`, `data-table`.");
const adapterSchema = z.enum(ADAPTERS).describe("How the library is installed / previewed.");
const licenceClassSchema = z.enum(LICENCE_CLASSES).describe("Licence class filter.");
const slugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[A-Za-z0-9@._-]+$/, "Slugs contain only letters, digits, @ . _ -");
const componentIdSchema = z
  .string()
  .min(3)
  .max(200)
  .regex(/^[A-Za-z0-9@._-]+\/[A-Za-z0-9@._/-]+$/, "Expected `<lib>/<item>`, e.g. `shadcn/button`")
  .describe("Component id `<lib>/<item>`, e.g. `shadcn/button`.");

// ---------------------------------------------------------------------------------------------
// Views (what agents see)

function round(n: number | null): number | null {
  return n === null ? null : Math.round(n * 10) / 10;
}

function isDemoItem(item: string): boolean {
  return /(?:^|[-_/])demo$/i.test(item);
}

function componentView(c: ComponentRecord, site: SiteConfig) {
  const urls = kesaiUrls(site.siteUrl);
  return {
    id: c.id,
    title: c.title,
    library: c.library,
    librarySlug: c.lib,
    stars: c.libraryStars,
    componentType: c.componentType,
    isDemo: isDemoItem(c.item),
    adapter: c.adapter,
    licence: c.licence,
    licenceClass: c.licenceClass,
    sizeKB: round(c.sizeKB),
    sizeTotalKB: round(c.sizeTotalKB),
    primitives: c.facts.primitives,
    engines: c.facts.engines,
    packages: c.facts.packages,
    filesAdded: c.facts.filesAdded,
    installCmd: c.installCmd,
    previewUrl: previewAssetUrl(site.previewOrigin, c.previewPath),
    kesaiUrl: urls.component(c.lib, c.item),
  };
}

function compareRow(c: ComponentRecord, site: SiteConfig) {
  const v = componentView(c, site);
  return {
    id: v.id,
    title: v.title,
    library: v.library,
    stars: v.stars,
    isDemo: v.isDemo,
    licence: v.licence,
    adapter: v.adapter,
    primitives: v.primitives,
    engines: v.engines,
    packages: v.packages,
    filesAdded: v.filesAdded,
    sizeKB: v.sizeKB,
    sizeTotalKB: v.sizeTotalKB,
    installCmd: v.installCmd,
    previewUrl: v.previewUrl,
    kesaiUrl: v.kesaiUrl,
  };
}

function libraryView(l: LibraryRecord, site: SiteConfig) {
  return {
    slug: l.slug,
    name: l.name,
    adapter: l.adapter,
    framework: l.framework,
    licence: l.licence,
    licenceClass: l.licenceClass,
    stars: l.stars,
    itemCount: l.itemCount,
    previewCount: l.previewCount,
    hasMeasuredPreviews: l.previewCount > 0,
    featured: l.featured,
    homepage: l.homepage,
    kesaiUrl: kesaiUrls(site.siteUrl).library(l.slug),
  };
}

export function compareData(record: CompareRecord, site: SiteConfig) {
  const rows = record.entries.map((e) => compareRow(e, site));
  const sized = rows.filter((r) => r.sizeKB !== null);
  const lightest = sized.reduce<(typeof rows)[number] | null>((best, r) => {
    if (best === null) return r;
    const rSize = r.sizeKB ?? Number.POSITIVE_INFINITY;
    const bSize = best.sizeKB ?? Number.POSITIVE_INFINITY;
    if (rSize !== bSize) return rSize < bSize ? r : best;
    // On an exact size tie, prefer a real library component over a demo item, then lower total bundle cost.
    if (r.isDemo !== best.isDemo) return r.isDemo ? best : r;
    const rTotal = r.sizeTotalKB ?? Number.POSITIVE_INFINITY;
    const bTotal = best.sizeTotalKB ?? Number.POSITIVE_INFINITY;
    return rTotal < bTotal ? r : best;
  }, null);
  const primitiveCounts = new Map<string, number>();
  for (const r of rows)
    for (const p of new Set(r.primitives)) {
      primitiveCounts.set(p, (primitiveCounts.get(p) ?? 0) + 1);
    }
  const [topPrimitive] = [...primitiveCounts].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  );
  return {
    type: record.type,
    label: record.label,
    ordering: record.source,
    kesaiUrl: kesaiUrls(site.siteUrl).compare(record.type),
    summary: {
      count: rows.length,
      libraries: new Set(rows.map((r) => r.library)).size,
      lightest: lightest
        ? { id: lightest.id, library: lightest.library, sizeKB: lightest.sizeKB }
        : null,
      mostCommonPrimitive: topPrimitive ? { name: topPrimitive[0], count: topPrimitive[1] } : null,
    },
    components: rows,
  };
}

export function componentResourceData(c: ComponentRecord, site: SiteConfig) {
  const urls = kesaiUrls(site.siteUrl);
  return {
    ...componentView(c, site),
    description: c.description,
    author: c.author,
    homepage: c.homepage,
    facts: c.facts,
    compareUrl: urls.compare(c.componentType),
    libraryUrl: urls.library(c.lib),
  };
}

// ---------------------------------------------------------------------------------------------
// Result helpers

type Json = Record<string, unknown>;

const NOT_CONFIGURED =
  "The Kesai catalog database is not configured on this server (dbConfigured: false), so results are empty.";

function ok(markdown: string, data: Json, catalog: CatalogProvider): CallToolResult {
  const payload = catalog.configured
    ? data
    : { ...data, dbConfigured: false, note: NOT_CONFIGURED };
  const text = catalog.configured ? markdown : `${markdown}\n\n> ${NOT_CONFIGURED}`;
  return {
    content: [
      { type: "text", text },
      { type: "text", text: JSON.stringify(payload) },
    ],
    structuredContent: payload,
  };
}

function fail(message: string): CallToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

/** Catalog failures become tool errors instead of JSON-RPC failures. */
function guard<A>(fn: (args: A) => Promise<CallToolResult>) {
  return async (args: A): Promise<CallToolResult> => {
    try {
      return await fn(args);
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Unexpected error.");
    }
  };
}

function kb(size: number | null): string {
  return size === null ? "size n/a" : `${round(size)} KB gzip`;
}

function bullet(v: ReturnType<typeof componentView>): string {
  const facts = [v.componentType, kb(v.sizeKB), v.primitives.join("/") || null, v.licence]
    .filter(Boolean)
    .join(" · ");
  return `- **${v.title}** — ${v.library} (\`${v.id}\`) · ${facts}${v.installCmd ? ` · \`${v.installCmd}\`` : ""} · ${v.kesaiUrl}`;
}

// ---------------------------------------------------------------------------------------------
// Server

export function createMcpServer(deps: ServerDeps): McpServer {
  const { catalog, site } = deps;
  const urls = kesaiUrls(site.siteUrl);

  const server = new McpServer(
    { name: "kesai", title: "Kesai MCP", version: SERVER_VERSION, websiteUrl: site.siteUrl },
    {
      // One line for all UI work: the playbook routes agents to find_references, so
      // REFERENCE_INSTRUCTIONS would repeat it.
      instructions: `${INSTRUCTIONS}\n${DESIGN_INSTRUCTIONS}`,
      // Workers forbid `eval`/`new Function`, so never fall back to AJV code generation.
      jsonSchemaValidator: new CfWorkerJsonSchemaValidator(),
      maxToolInputElements: 64,
    },
  );

  // 1. search_components ----------------------------------------------------------------------
  server.registerTool(
    "search_components",
    {
      title: "Search components",
      description:
        "Free-text search over Kesai's measured component previews (title, type, library). Filter by type, adapter, primitive (e.g. Radix, React Aria), licence class and max gzip size. Returns ranked components plus matching libraries.",
      inputSchema: {
        query: z.string().min(1).max(120).describe("What to look for, e.g. `date picker`."),
        type: typeSchema.optional(),
        adapter: adapterSchema.optional(),
        primitive: z
          .string()
          .min(1)
          .max(60)
          .optional()
          .describe("Case-insensitive substring of a headless primitive, e.g. `radix`."),
        licenceClass: licenceClassSchema.optional(),
        maxSizeKb: z.number().positive().max(10_000).optional().describe("Max gzip size in KB."),
        limit: z.number().int().min(1).max(25).default(10),
      },
      annotations: { title: "Search components", ...READ_ONLY, openWorldHint: false },
    },
    guard(async (args) => {
      const query = args.query.trim();
      if (!query || searchTokens(query).length === 0) {
        return fail("query must contain at least one search term.");
      }
      const [components, libs] = await Promise.all([
        catalog.searchComponents({
          query,
          type: args.type ? typeSlug(args.type) : undefined,
          adapter: args.adapter,
          primitive: args.primitive?.trim() || undefined,
          licenceClass: args.licenceClass,
          maxSizeKb: args.maxSizeKb,
          limit: args.limit,
        }),
        catalog.listLibraries({
          query,
          adapter: args.adapter,
          licenceClass: args.licenceClass,
          hasPreviews: true,
          limit: 5,
        }),
      ]);
      const views = components.map((c) => componentView(c, site));
      const libViews = libs.map((l) => libraryView(l, site));
      const md = [
        `Found ${views.length} component${views.length === 1 ? "" : "s"} for "${query}".`,
        ...views.map(bullet),
        ...(libViews.length
          ? [
              "",
              "Libraries:",
              ...libViews.map((l) => `- **${l.name}** (\`${l.slug}\`) · ${l.kesaiUrl}`),
            ]
          : []),
      ].join("\n");
      return ok(md, { query, components: views, libraries: libViews }, catalog);
    }),
  );

  // 2. compare_components ---------------------------------------------------------------------
  server.registerTool(
    "compare_components",
    {
      title: "Compare components",
      description:
        "Side-by-side matrix of one component type across libraries (curated compare-set order when available): stars, licence, adapter, primitives, engines, packages, files added, gzip size, install command and links, plus summary stats.",
      inputSchema: {
        type: typeSchema,
        adapter: adapterSchema.optional(),
        limit: z.number().int().min(1).max(25).default(12),
      },
      annotations: { title: "Compare components", ...READ_ONLY, openWorldHint: false },
    },
    guard(async (args) => {
      const type = typeSlug(args.type);
      if (!type) return fail("type must be a component type slug, e.g. `date-picker`.");
      const record = await catalog.compare(type, { adapter: args.adapter, limit: args.limit });
      if (!record) {
        if (!catalog.configured)
          return ok(`No comparison for \`${type}\`.`, { type, components: [] }, catalog);
        return fail(
          `No component type \`${type}\` on Kesai. Read the kesai://types resource or use search_components to find valid types.`,
        );
      }
      const data = compareData(record, site);
      const md = [
        `**${data.label}** — ${data.summary.count} components from ${data.summary.libraries} libraries (${data.kesaiUrl})`,
        data.summary.lightest
          ? `Lightest: ${data.summary.lightest.library} (${kb(data.summary.lightest.sizeKB)}).`
          : null,
        data.summary.mostCommonPrimitive
          ? `Most common primitive: ${data.summary.mostCommonPrimitive.name} (${data.summary.mostCommonPrimitive.count}).`
          : null,
        "",
        "| Library | Size | Primitives | Licence | Install |",
        "| --- | --- | --- | --- | --- |",
        ...data.components.map(
          (r) =>
            `| ${r.library} (\`${r.id}\`) | ${kb(r.sizeKB)} | ${r.primitives.join(", ") || "—"} | ${r.licence} | ${r.installCmd ? `\`${r.installCmd}\`` : "—"} |`,
        ),
      ]
        .filter((l) => l !== null)
        .join("\n");
      return ok(md, data, catalog);
    }),
  );

  // 3. get_component_source -------------------------------------------------------------------
  server.registerTool(
    "get_component_source",
    {
      title: "Get component source",
      description:
        "Component metadata, measured facts, install command, canonical Kesai URL and its source files (bundled under a credit header by default). Use the `id` from search/compare results.",
      inputSchema: {
        id: componentIdSchema,
        includeCredit: z
          .boolean()
          .default(true)
          .describe("Include the author/licence credit header (recommended)."),
        format: z
          .enum(["bundled", "files", "both"])
          .default("bundled")
          .describe(
            "Payload shape for source code: `bundled` (single string, fewest tokens), `files` (per-file array), or `both`.",
          ),
      },
      annotations: { title: "Get component source", ...READ_ONLY, openWorldHint: false },
    },
    guard(async (args) => {
      const id = args.id.trim();
      if (!parseComponentId(id))
        return fail("id must look like `<lib>/<item>`, e.g. `shadcn/button`.");
      const c = await catalog.getComponent(id);
      if (!c) {
        if (!catalog.configured) return ok(`Component \`${id}\` not found.`, { id }, catalog);
        return fail(`Component \`${id}\` not found on Kesai. Use search_components to find ids.`);
      }
      const meta = componentResourceData(c, site);
      const source = await fetchSourceFiles(site.previewOrigin, c.sourceFile, {
        fetch: deps.fetch,
      });
      const credit: CreditInfo = {
        library: c.library,
        author: c.author,
        licence: c.licence,
        source: c.homepage,
        item: c.title,
      };
      const lang = c.adapter === "html" ? "html" : "js";
      if (!source.ok) {
        const md = [
          `**${c.title}** — ${c.library} (${meta.kesaiUrl})`,
          c.installCmd ? `Install: \`${c.installCmd}\`` : null,
          `Source not available: ${source.reason}${c.installCmd ? " Use the install command instead." : ""}`,
        ]
          .filter(Boolean)
          .join("\n");
        return ok(md, { ...meta, source: null, sourceNote: source.reason }, catalog);
      }
      const files = source.files;
      const bundled = args.includeCredit ? bundleSource(credit, files, site.siteName, lang) : null;
      const fence = lang === "html" ? "html" : "tsx";
      const body = bundled ?? files.map((f) => `// ${f.path}\n${f.content.trim()}\n`).join("\n");
      const md = [
        `**${c.title}** — ${c.library} · ${c.licence} (${meta.kesaiUrl})`,
        c.installCmd ? `Install: \`${c.installCmd}\`` : null,
        `Files: ${files.map((f) => f.path).join(", ")}`,
        "",
        `\`\`\`${fence}`,
        body.trimEnd(),
        "```",
      ]
        .filter((l) => l !== null)
        .join("\n");
      const sourcePayload =
        args.format === "both"
          ? { files, bundled, creditIncluded: args.includeCredit }
          : args.format === "files" || !bundled
            ? { files, bundled: null, creditIncluded: args.includeCredit }
            : {
                filePaths: files.map((f) => f.path),
                bundled,
                creditIncluded: args.includeCredit,
              };
      return {
        content: [{ type: "text", text: md }],
        structuredContent: {
          ...meta,
          source: sourcePayload,
        },
      };
    }),
  );

  // 4. list_libraries -------------------------------------------------------------------------
  server.registerTool(
    "list_libraries",
    {
      title: "List libraries",
      description:
        "Indexed UI component libraries with adapter, framework, licence, stars, item/preview counts and Kesai links. Featured and highest-ranked first.",
      inputSchema: {
        query: z.string().min(1).max(120).optional().describe("Match name, slug or description."),
        adapter: adapterSchema.optional(),
        framework: z.string().min(1).max(40).optional().describe("e.g. `react`, `vue`, `svelte`."),
        licenceClass: licenceClassSchema.optional(),
        featuredOnly: z.boolean().optional(),
        hasPreviews: z
          .boolean()
          .optional()
          .describe("Only return libraries that have live, measured previews."),
        limit: z.number().int().min(1).max(50).default(20),
      },
      annotations: { title: "List libraries", ...READ_ONLY, openWorldHint: false },
    },
    guard(async (args) => {
      const libs = await catalog.listLibraries({
        query: args.query?.trim() || undefined,
        adapter: args.adapter,
        framework: args.framework?.trim() || undefined,
        licenceClass: args.licenceClass,
        featuredOnly: args.featuredOnly,
        hasPreviews: args.hasPreviews,
        limit: args.limit,
      });
      const views = libs.map((l) => libraryView(l, site));
      const md = [
        `${views.length} librar${views.length === 1 ? "y" : "ies"}.`,
        ...views.map(
          (l) =>
            `- **${l.name}** (\`${l.slug}\`) · ${l.adapter}${l.framework ? ` · ${l.framework}` : ""} · ${l.licence}${l.stars !== null ? ` · ★${l.stars}` : ""} · ${l.previewCount} previews · ${l.kesaiUrl}`,
        ),
      ].join("\n");
      return ok(md, { libraries: views }, catalog);
    }),
  );

  // 5. get_library ----------------------------------------------------------------------------
  server.registerTool(
    "get_library",
    {
      title: "Get library",
      description:
        "One library's metadata and its live, measured previews (optionally filtered by component type).",
      inputSchema: {
        slug: slugSchema.describe("Library slug, e.g. `shadcn`."),
        type: typeSchema.optional(),
        limit: z.number().int().min(1).max(50).default(25),
      },
      annotations: { title: "Get library", ...READ_ONLY, openWorldHint: false },
    },
    guard(async (args) => {
      const detail = await catalog.getLibrary(args.slug, {
        type: args.type ? typeSlug(args.type) : undefined,
        limit: args.limit,
      });
      if (!detail) {
        if (!catalog.configured)
          return ok(`Library \`${args.slug}\` not found.`, { slug: args.slug }, catalog);
        return fail(
          `Library \`${args.slug}\` not found on Kesai. Use list_libraries to find slugs.`,
        );
      }
      const library = {
        ...libraryView(detail.library, site),
        description: detail.library.description,
        repo: detail.library.repo,
        author: detail.library.author,
        archived: detail.library.archived,
      };
      const items = detail.previews.map((p) => {
        const v = componentView(p, site);
        return {
          id: v.id,
          title: v.title,
          componentType: v.componentType,
          sizeKB: v.sizeKB,
          installCmd: v.installCmd,
          previewUrl: v.previewUrl,
          kesaiUrl: v.kesaiUrl,
        };
      });
      const md = [
        `**${library.name}** (\`${library.slug}\`) · ${library.adapter} · ${library.licence} · ${library.kesaiUrl}`,
        library.description ?? null,
        `${items.length} of ${library.previewCount} previews:`,
        ...items.map((i) => `- ${i.title} (\`${i.id}\`) · ${i.componentType} · ${kb(i.sizeKB)}`),
      ]
        .filter((l) => l !== null)
        .join("\n");
      return ok(md, { library, previews: items }, catalog);
    }),
  );

  // 6. get_shortlist --------------------------------------------------------------------------
  server.registerTool(
    "get_shortlist",
    {
      title: "Get public shortlist",
      description:
        "A public Kesai shortlist by slug: its title, canonical URL and ordered components. Private shortlists are never returned.",
      inputSchema: { slug: slugSchema.describe("Public shortlist slug.") },
      annotations: { title: "Get public shortlist", ...READ_ONLY, openWorldHint: false },
    },
    guard(async (args) => {
      const list = await catalog.getPublicShortlist(args.slug);
      if (!list) {
        if (!catalog.configured)
          return ok(`Shortlist \`${args.slug}\` not found.`, { slug: args.slug }, catalog);
        return fail(`Shortlist \`${args.slug}\` not found or not public.`);
      }
      const components = list.entries.map((e, i) => {
        const v = componentView(e, site);
        return {
          position: i + 1,
          id: v.id,
          title: v.title,
          library: v.library,
          componentType: v.componentType,
          licence: v.licence,
          sizeKB: v.sizeKB,
          installCmd: v.installCmd,
          previewUrl: v.previewUrl,
          kesaiUrl: v.kesaiUrl,
        };
      });
      const url = urls.shortlist(list.slug);
      const md = [
        `**${list.title}** — ${components.length} components (${url})`,
        ...components.map(
          (c) =>
            `${c.position}. ${c.title} — ${c.library} (\`${c.id}\`) · ${c.licence}${c.installCmd ? ` · \`${c.installCmd}\`` : ""}`,
        ),
      ].join("\n");
      return ok(md, { slug: list.slug, title: list.title, url, components }, catalog);
    }),
  );

  // 7–8. get_site, find_components_like ----------------------------------------------------
  registerSiteTools(server, { sites: deps.sites ?? emptySites, catalog, site });
  registerReferences(server, { sites: deps.sites ?? emptySites, catalog, site });

  // Resources ---------------------------------------------------------------------------------
  const json = (uri: string, data: unknown) => ({
    contents: [{ uri, mimeType: "application/json", text: JSON.stringify(data) }],
  });
  const one = (v: string | string[] | undefined) => {
    const raw = Array.isArray(v) ? v.join("/") : (v ?? "");
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  };
  const notFound = (uri: string) =>
    Object.assign(new Error(`Resource not found: ${uri}`), { code: -32002 });

  server.registerResource(
    "types",
    "kesai://types",
    {
      title: "Component types",
      description: "Every component type with preview/library counts and compare availability.",
      mimeType: "application/json",
    },
    async (uri) => {
      const types = await catalog.listTypes();
      return json(uri.href, {
        dbConfigured: catalog.configured,
        types: types.map((t) => ({
          ...t,
          compareResource: `kesai://compare/${encodeURIComponent(t.type)}`,
          kesaiUrl: urls.compare(t.type),
        })),
      });
    },
  );

  server.registerResource(
    "compare",
    new ResourceTemplate("kesai://compare/{type}", {
      list: async () => {
        const types = await catalog.listTypes();
        return {
          resources: types
            .filter((t) => t.hasCompareSet)
            .map((t) => ({
              uri: `kesai://compare/${encodeURIComponent(t.type)}`,
              name: `Compare ${t.label}`,
              mimeType: "application/json",
            })),
        };
      },
    }),
    {
      title: "Component comparison",
      description: "Structured comparison JSON for one component type.",
      mimeType: "application/json",
    },
    async (uri, vars) => {
      const type = typeSlug(one(vars.type));
      const record = type ? await catalog.compare(type, { limit: 25 }) : null;
      if (!record) throw notFound(uri.href);
      return json(uri.href, compareData(record, site));
    },
  );

  server.registerResource(
    "component",
    new ResourceTemplate("kesai://component/{lib}/{item}", { list: undefined }),
    {
      title: "Component",
      description: "Metadata, measured facts, install command and links for one component.",
      mimeType: "application/json",
    },
    async (uri, vars) => {
      const id = `${one(vars.lib)}/${one(vars.item)}`;
      const c = parseComponentId(id) ? await catalog.getComponent(id) : null;
      if (!c) throw notFound(uri.href);
      return json(uri.href, componentResourceData(c, site));
    },
  );

  // Prompt ------------------------------------------------------------------------------------
  server.registerPrompt(
    "pick_component",
    {
      title: "Pick a component",
      description:
        "Agent workflow: compare a component type on Kesai, filter by constraints, recommend the top 2 and fetch the chosen source.",
      argsSchema: {
        componentType: z.string().min(1).max(64).describe("e.g. `date-picker`"),
        requirements: z.string().max(500).optional().describe("Free-text needs (a11y, styling…)."),
        maxSizeKb: z.string().max(10).optional().describe("Max gzip size in KB."),
        primitive: z.string().max(60).optional().describe("Preferred primitive, e.g. `Radix`."),
      },
    },
    (args) => {
      const type = typeSlug(args.componentType) || args.componentType;
      const constraints = [
        args.maxSizeKb ? `- gzip size ≤ ${args.maxSizeKb} KB` : null,
        args.primitive ? `- built on ${args.primitive}` : null,
        args.requirements ? `- requirements: ${args.requirements}` : null,
      ].filter(Boolean);
      const text = [
        `Pick the best ${typeLabel(type).toLowerCase()} (\`${type}\`) for this project using Kesai.`,
        "",
        "Constraints:",
        ...(constraints.length ? constraints : ["- none beyond fitting the existing stack"]),
        "",
        "Steps:",
        `1. Call \`compare_components\` with \`{ "type": "${type}" }\`.`,
        "2. Drop candidates that break a constraint (size, primitive, licence, framework).",
        "3. Recommend the top 2 with concrete trade-offs (size, primitives, deps, licence) and each one's kesaiUrl.",
        "4. For the chosen pick, call `get_component_source` with its `id` and keep the credit header.",
      ].join("\n");
      return {
        description: `Pick a ${type} on Kesai`,
        messages: [{ role: "user", content: { type: "text", text } }],
      };
    },
  );

  // Design workflow: get_design_playbook, check_design, design_ui (design/tools.ts) -----------
  registerDesignTools(server, {
    auditUrl: deps.auditUrl,
    sites: deps.sites ?? emptySites,
    siteUrl: site.siteUrl,
  });

  return server;
}
