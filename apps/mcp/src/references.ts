// find_references: whole screens of real products as design references, by screen pattern.
// Each reference is an approved screen from /sites with reviewed "why it works" notes, measured
// specs (type, spacing, radius, colours; each value says how it was obtained) and the installable
// components matched to its parts. Results are picked to differ from each other on purpose: other
// products, other themes, densities, accents and type, not five takes on one house style.
//
// Registered from server.ts with one line, so other tools can be added there without conflicts.

import {
  PATTERN_LABELS,
  patternLabel,
  resolvePattern,
  SCREEN_DENSITIES,
  SCREEN_MODES,
  SCREEN_PATTERNS,
  type ScreenDensity,
  type ScreenMode,
  type ScreenPattern,
  type ScreenSpecs,
  specsDigest,
} from "@cc/core/sites";
import { type McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { type CatalogProvider, kesaiUrls, previewAssetUrl } from "./data.ts";
import type { SiteConfig } from "./env.ts";
import type { ReferenceRecord, SitesProvider } from "./sites.ts";

export const REFERENCE_TOOL_NAMES = ["find_references"] as const;
export const REFERENCE_RESOURCE_URIS = ["kesai://references/{pattern}"] as const;

/** Appended to the server's connect-time instructions. */
export const REFERENCE_INSTRUCTIONS =
  "Before designing a screen (dashboard, table, settings, search, chat, pricing…), call find_references with its pattern: real shipped screens with why-they-work notes, measured specs and matched installable components. Study them for structure and rhythm; never copy their screenshots, logos or brand.";

export const DEFAULT_LIMIT = 4;
export const MAX_LIMIT = 6;

const USAGE =
  "References for study: structure, hierarchy, spacing and type. Don't ship these screenshots, logos, copy or brand colours; adapt the mechanisms to your own tokens. Screens are credited to their products (sourceUrl).";

export type ThemeFilter = "light" | "dark" | "any";

export interface ReferenceQuery {
  pattern: ScreenPattern;
  mode?: ScreenMode;
  density?: ScreenDensity;
  theme?: ThemeFilter;
  limit: number;
}

export interface Picked {
  record: ReferenceRecord;
  /** Every requested filter holds (otherwise it was added to fill the list; see `note`). */
  exact: boolean;
}

// ---------------------------------------------------------------------------------------------
// Diversity: a rough "look" per screen, so the picks differ in more than the product name.

interface Look {
  site: string;
  category: string;
  mode: string;
  density: string;
  base: "light" | "dark";
  /** Accent hue family (0–11, 30° each), or -1 for none. */
  hue: number;
  font: string;
  /** sharp (≤3px), soft (≤8px) or round. */
  corners: string;
}

function hueOf(hex: string | undefined): number {
  if (!hex) return -1;
  const n = Number.parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const c = max - min;
  if (c < 0.15) return -1;
  let h = max === r ? ((g - b) / c) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4;
  h = (h * 60 + 360) % 360;
  return Math.floor(h / 30);
}

export function lookOf(record: ReferenceRecord): Look {
  const specs = record.screen.specs;
  const radius = specs?.radius?.[0];
  return {
    site: record.site.slug,
    category: record.site.category,
    mode: record.screen.mode ?? "",
    density: record.screen.density ?? "",
    base: record.screen.themes[0] === "dark" ? "dark" : "light",
    hue: hueOf(specs?.palette?.accent ?? specs?.accents?.[0]),
    font: (specs?.fonts?.[0] ?? "").toLowerCase(),
    corners: radius === undefined ? "" : radius <= 3 ? "sharp" : radius <= 8 ? "soft" : "round",
  };
}

/** How much a candidate repeats what is already picked (0 = nothing in common). */
function sameness(look: Look, picked: readonly Look[]): number {
  let score = 0;
  for (const p of picked) {
    if (p.site === look.site) score += 5;
    if (p.category === look.category) score += 0.8;
    if (p.density && p.density === look.density) score += 0.6;
    if (p.base === look.base) score += 0.5;
    if (p.hue !== -1 && p.hue === look.hue) score += 0.7;
    if (p.font && p.font === look.font) score += 0.5;
    if (p.corners && p.corners === look.corners) score += 0.3;
    if (p.mode && p.mode === look.mode) score += 0.2;
  }
  return score;
}

function matchesFilters(record: ReferenceRecord, q: ReferenceQuery): boolean {
  if (q.mode && record.screen.mode !== q.mode) return false;
  if (q.density && record.screen.density !== q.density) return false;
  if (q.theme === "light" && !record.screen.themes.includes("light")) return false;
  if (q.theme === "dark" && !record.screen.themes.includes("dark") && !record.screen.imageDark) {
    return false;
  }
  return true;
}

/**
 * Pick up to `limit` references for a pattern: the requested filters first (exact), then the
 * nearest relaxed ones to fill the list. Each pick maximises relevance minus sameness to the
 * picks before it, so results spread across products and looks. Deterministic: `records` come in
 * curated order (site position, then screen position), which breaks ties.
 */
export function pickReferences(records: readonly ReferenceRecord[], q: ReferenceQuery): Picked[] {
  const pool = records
    .filter((r) => r.screen.patterns.includes(q.pattern))
    .map((record, order) => {
      const rank = record.screen.patterns.indexOf(q.pattern);
      return {
        record,
        order,
        look: lookOf(record),
        exact: matchesFilters(record, q),
        relevance: rank === 0 ? 2 : rank === 1 ? 1.3 : 0.9,
      };
    });
  const picked: (typeof pool)[number][] = [];
  while (picked.length < q.limit) {
    const left = pool.filter((c) => !picked.includes(c));
    if (!left.length) break;
    const looks = picked.map((p) => p.look);
    const best = left
      .map((c) => ({ c, score: c.relevance + (c.exact ? 10 : 0) - sameness(c.look, looks) }))
      .sort(
        // Ties keep the curated order: site position, then screen position.
        (a, b) => b.score - a.score || a.c.order - b.c.order,
      )[0];
    if (!best) break;
    picked.push(best.c);
  }
  return picked.map((p) => ({ record: p.record, exact: p.exact }));
}

// ---------------------------------------------------------------------------------------------
// Views (compact: this lands in an agent's context)

function specsView(specs: ScreenSpecs | null, density: ScreenDensity | null) {
  const out: Record<string, unknown> = {};
  if (specs?.typeSizes) out.typeSizes = specs.typeSizes;
  if (specs?.fonts) out.fonts = specs.fonts;
  if (specs?.spacing) out.spacing = specs.spacing;
  if (specs?.grid) out.grid = specs.grid;
  if (specs?.radius) out.radius = specs.radius;
  if (specs?.accentCount !== undefined) out.accentCount = specs.accentCount;
  if (specs?.controlHeight) out.controlHeight = specs.controlHeight;
  if (specs?.palette) out.palette = specs.palette;
  if (density) out.density = density;
  // How values were obtained: one word when they share a method, otherwise per value.
  const methods = specs ? [...new Set(Object.values(specs.method))] : [];
  if (methods.length === 1) out.measured = methods[0];
  else if (methods.length > 1 && specs) out.method = specs.method;
  return out;
}

async function referenceView(
  { record, exact }: Picked,
  q: ReferenceQuery,
  catalog: CatalogProvider,
  site: SiteConfig,
) {
  const { site: owner, screen, parts } = record;
  const dark = q.theme === "dark" && Boolean(screen.imageDark);
  const asset = (path: string | null | undefined) => previewAssetUrl(site.previewOrigin, path);
  const theme = dark ? "dark" : (screen.themes[0] ?? "light");

  const ids = [
    ...new Set(
      parts.flatMap((p) =>
        [...p.matches]
          .sort((a, b) => b.score - a.score)
          .slice(0, 1)
          .map((m) => m.id),
      ),
    ),
  ].slice(0, 4);
  const urls = kesaiUrls(site.siteUrl);
  const components = (await Promise.all(ids.map((id) => catalog.getComponent(id)))).flatMap((c) =>
    c
      ? [
          {
            library: c.lib,
            item: c.item,
            title: c.title,
            installCmd: c.installCmd,
            url: urls.component(c.lib, c.item),
          },
        ]
      : [],
  );

  const partCrops = parts.flatMap((p) => {
    const imageUrl = asset(dark && p.cropDark ? p.cropDark : p.crop);
    return imageUrl ? [{ label: p.label, type: p.componentType, imageUrl }] : [];
  });

  const builtWith = owner.builtWith.map(
    (b) => `${b.name} (${b.tag === "own" ? "own design" : b.tag})`,
  );
  return {
    site: owner.slug,
    siteName: owner.name,
    screen: screen.slug,
    title: screen.title,
    pattern: q.pattern,
    ...(screen.patterns.length > 1
      ? { alsoShows: screen.patterns.filter((p) => p !== q.pattern) }
      : {}),
    mode: screen.mode,
    theme,
    imageUrl: asset(dark ? screen.imageDark : screen.imageLight),
    ...(partCrops.length ? { partCrops: partCrops.slice(0, 4) } : {}),
    whyItWorks: screen.why,
    specs: specsView(screen.specs, screen.density),
    digest: specsDigest(screen.specs),
    components,
    sourceUrl: screen.sourceUrl,
    ...(builtWith.length ? { builtWith } : {}),
    kesaiUrl: `${site.siteUrl.replace(/\/+$/, "")}/sites/${encodeURIComponent(owner.slug)}`,
    ...(exact ? {} : { relaxed: true }),
  };
}

type ReferenceView = Awaited<ReturnType<typeof referenceView>>;

function noteFor(
  q: ReferenceQuery,
  picked: readonly Picked[],
  available: number,
  covered: readonly ScreenPattern[],
): string | null {
  const filters = [
    q.mode ? `mode=${q.mode}` : null,
    q.density ? `density=${q.density}` : null,
    q.theme && q.theme !== "any" ? `theme=${q.theme}` : null,
  ].filter(Boolean);
  const exact = picked.filter((p) => p.exact).length;
  const notes: string[] = [];
  if (!available) {
    notes.push(
      `No approved ${patternLabel(q.pattern).toLowerCase()} references yet.${covered.length ? ` Patterns with references: ${covered.join(", ")}.` : ""}`,
    );
  } else if (filters.length && exact < picked.length) {
    notes.push(
      `${exact} of ${picked.length} match ${filters.join(", ")}; the rest are the closest others, marked relaxed.`,
    );
  }
  if (available && available < q.limit) {
    notes.push(
      available === 1
        ? `Only 1 ${q.pattern} reference exists so far.`
        : `Only ${available} ${q.pattern} references exist so far.`,
    );
  }
  return notes.length ? notes.join(" ") : null;
}

export async function findReferences(
  provider: SitesProvider,
  catalog: CatalogProvider,
  site: SiteConfig,
  q: ReferenceQuery,
): Promise<{ references: ReferenceView[]; note: string | null }> {
  const all = await provider.listReferences();
  const available = all.filter((r) => r.screen.patterns.includes(q.pattern)).length;
  const picked = pickReferences(all, q);
  const references = await Promise.all(picked.map((p) => referenceView(p, q, catalog, site)));
  const covered = SCREEN_PATTERNS.filter((p) => all.some((r) => r.screen.patterns.includes(p)));
  return { references, note: noteFor(q, picked, available, covered) };
}

function markdown(q: ReferenceQuery, references: readonly ReferenceView[], note: string | null) {
  const lines = [
    `${references.length} ${patternLabel(q.pattern).toLowerCase()} reference${references.length === 1 ? "" : "s"} from real products${note ? ` (${note})` : ""}:`,
  ];
  for (const [i, r] of references.entries()) {
    lines.push(
      "",
      `${i + 1}. **${r.siteName}: ${r.title}** · ${[r.mode, r.specs.density, r.theme].filter(Boolean).join(" · ")}${r.relaxed ? " · relaxed" : ""}`,
      `   Image: ${r.imageUrl}`,
      ...r.whyItWorks.map((w) => `   - ${w}`),
    );
    if (r.digest) lines.push(`   Specs: ${r.digest}`);
    if (r.components.length) {
      lines.push(
        `   Start from: ${r.components.map((c) => `${c.library}/${c.item}${c.installCmd ? ` (\`${c.installCmd}\`)` : ""}`).join("; ")}`,
      );
    }
    lines.push(`   Source: ${r.sourceUrl}`);
  }
  lines.push("", USAGE);
  return lines.join("\n");
}

// ---------------------------------------------------------------------------------------------
// Registration

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true } as const;
const NOT_CONFIGURED =
  "The Kesai database is not configured on this server (dbConfigured: false), so there are no references.";

function result(markdownText: string, data: Record<string, unknown>, configured: boolean) {
  const payload = configured ? data : { ...data, dbConfigured: false, note: NOT_CONFIGURED };
  const text = configured ? markdownText : `${markdownText}\n\n> ${NOT_CONFIGURED}`;
  return {
    content: [
      { type: "text" as const, text },
      { type: "text" as const, text: JSON.stringify(payload) },
    ],
    structuredContent: payload,
  } satisfies CallToolResult;
}

function fail(message: string): CallToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

const patternList = SCREEN_PATTERNS.join(", ");

export function registerReferences(
  server: McpServer,
  deps: { sites: SitesProvider; catalog: CatalogProvider; site: SiteConfig },
): void {
  const { sites: provider, catalog, site } = deps;

  server.registerTool(
    "find_references",
    {
      title: "Find design references",
      description: `Real shipped screens for a screen pattern, picked to differ from each other (products, themes, density, type). Each has an image URL, part crops, why-it-works notes, measured specs (type sizes, spacing, radius, accent count, palette) and matched installable components. Call before designing a screen. Patterns: ${patternList}.`,
      inputSchema: {
        pattern: z
          .string()
          .min(2)
          .max(40)
          .describe("Screen pattern, e.g. `dashboard`, `table`, `settings` (aliases accepted)."),
        mode: z
          .enum(SCREEN_MODES)
          .optional()
          .describe("`platform` (app UI) or `website` (public pages)."),
        density: z.enum(SCREEN_DENSITIES).optional(),
        theme: z.enum(["light", "dark", "any"]).optional(),
        limit: z.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
      },
      annotations: { title: "Find design references", ...READ_ONLY, openWorldHint: false },
    },
    async (args): Promise<CallToolResult> => {
      try {
        const pattern = resolvePattern(args.pattern);
        if (!pattern) {
          return fail(`Unknown pattern "${args.pattern}". Use one of: ${patternList}.`);
        }
        const q: ReferenceQuery = {
          pattern,
          mode: args.mode,
          density: args.density,
          theme: args.theme,
          limit: args.limit,
        };
        const { references, note } = await findReferences(provider, catalog, site, q);
        const data = { references, ...(note ? { note } : {}), usage: USAGE };
        return result(markdown(q, references, note), data, provider.configured);
      } catch (error) {
        return fail(error instanceof Error ? error.message : "Unexpected error.");
      }
    },
  );

  server.registerResource(
    "references",
    new ResourceTemplate("kesai://references/{pattern}", {
      list: async () => {
        const all = await provider.listReferences();
        return {
          resources: SCREEN_PATTERNS.filter((p) =>
            all.some((r) => r.screen.patterns.includes(p)),
          ).map((p) => ({
            uri: `kesai://references/${p}`,
            name: `${PATTERN_LABELS[p]} references`,
            mimeType: "application/json",
          })),
        };
      },
    }),
    {
      title: "Design references",
      description:
        "Diverse real-product references for one screen pattern (same as find_references).",
      mimeType: "application/json",
    },
    async (uri, vars) => {
      const raw = Array.isArray(vars.pattern) ? vars.pattern.join("/") : (vars.pattern ?? "");
      const pattern = resolvePattern(decodeURIComponent(raw));
      if (!pattern) {
        throw Object.assign(new Error(`Resource not found: ${uri.href}`), { code: -32002 });
      }
      const { references, note } = await findReferences(provider, catalog, site, {
        pattern,
        limit: MAX_LIMIT,
      });
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify({ pattern, references, ...(note ? { note } : {}), usage: USAGE }),
          },
        ],
      };
    },
  );
}
