// Sites on MCP: real product UI, outlined part by part, with the closest installable components.
// Only approved parts of non-archived sites are visible here, exactly like kesai.dev/sites.

import { typeLabel } from "@cc/core";
import {
  BUILT_WITH_LABELS,
  type BuiltWithClaim,
  type BuiltWithTag,
  buildPartPrompt,
  liveMatches,
  type PartMatch,
  type ScreenDensity,
  type ScreenMode,
  type ScreenPattern,
  type ScreenSpecs,
  type ScreenTheme,
  siteCategoryLabel,
} from "@cc/core/sites";
import { and, asc, type Database, eq, siteParts, siteScreens, sites, withDbClient } from "@cc/db";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import {
  CatalogError,
  type CatalogProvider,
  type ComponentRecord,
  kesaiUrls,
  previewAssetUrl,
  typeSlug,
} from "./data.ts";
import { connectionString, type Env, type SiteConfig } from "./env.ts";

// ---------------------------------------------------------------------------------------------
// Records and providers

export interface SiteRecord {
  slug: string;
  name: string;
  url: string;
  category: string;
  summary: string;
  ossAlternativeTo: string | null;
  builtWith: BuiltWithClaim[];
}

export interface ScreenRecord {
  id: string;
  slug: string;
  title: string;
  imageLight: string;
  imageDark: string | null;
  sourceUrl: string;
  capturedAt: string;
}

export interface PartRecord {
  id: string;
  siteSlug: string;
  screenSlug: string;
  slug: string;
  label: string;
  componentType: string;
  builtWith: BuiltWithClaim | null;
  notes: string | null;
  matches: PartMatch[];
  /** Path of the part's own crop on the preview origin (light), when published. */
  crop?: string | null;
  /** The same crop from the dark screenshot, when the site has one. */
  cropDark?: string | null;
}

/** A whole screen offered as a design reference: approved, with patterns, notes and specs. */
export interface ReferenceRecord {
  site: SiteRecord & { position: number };
  screen: ScreenRecord & {
    patterns: ScreenPattern[];
    mode: ScreenMode | null;
    density: ScreenDensity | null;
    themes: ScreenTheme[];
    why: string[];
    specs: ScreenSpecs | null;
  };
  /** Approved parts on this screen, in order. */
  parts: PartRecord[];
}

export interface SiteDetailRecord {
  site: SiteRecord;
  screens: ScreenRecord[];
  parts: PartRecord[];
}

export interface SitesProvider {
  readonly configured: boolean;
  listSites(): Promise<SiteRecord[]>;
  getSite(slug: string): Promise<SiteDetailRecord | null>;
  /** Approved parts of one type across every live site, with their site. */
  partsOfType(type: string, limit: number): Promise<{ site: SiteRecord; part: PartRecord }[]>;
  /** Every approved reference screen of every live site (a small set: filtered in memory). */
  listReferences(): Promise<ReferenceRecord[]>;
}

export const emptySites: SitesProvider = {
  configured: false,
  listSites: async () => [],
  getSite: async () => null,
  partsOfType: async () => [],
  listReferences: async () => [],
};

function claimOf(p: {
  builtWith: string | null;
  builtWithName: string | null;
  builtWithUrl: string | null;
  builtWithNote: string | null;
}): BuiltWithClaim | null {
  if (!p.builtWith || !p.builtWithName) return null;
  return {
    name: p.builtWithName,
    tag: p.builtWith as BuiltWithTag,
    url: p.builtWithUrl,
    note: p.builtWithNote,
  };
}

function toSite(row: typeof sites.$inferSelect): SiteRecord {
  return {
    slug: row.slug,
    name: row.name,
    url: row.url,
    category: row.category,
    summary: row.summary,
    ossAlternativeTo: row.ossAlternativeTo,
    builtWith: row.builtWith ?? [],
  };
}

function toPart(row: typeof siteParts.$inferSelect, screenSlug: string): PartRecord {
  return {
    id: row.id,
    siteSlug: row.siteSlug,
    screenSlug,
    slug: row.slug,
    label: row.label,
    componentType: row.componentType,
    builtWith: claimOf(row),
    notes: row.notes,
    matches: row.matches ?? [],
    crop: row.crop?.light ?? null,
    cropDark: row.crop?.dark ?? null,
  };
}

const MCP_SITES_CACHE_TTL_MS = 30 * 60_000;
const MCP_SITES_CACHE_MAX = 128;
const mcpSitesCache = new Map<string, { promise: Promise<unknown>; expiresAt: number }>();

function cachedSiteRead<T>(key: string, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = mcpSitesCache.get(key);
  if (hit && hit.expiresAt > now) {
    return hit.promise as Promise<T>;
  }
  const promise = load().catch((err) => {
    if (mcpSitesCache.get(key)?.promise === promise) mcpSitesCache.delete(key);
    throw err;
  });
  if (mcpSitesCache.size >= MCP_SITES_CACHE_MAX) {
    const oldest = mcpSitesCache.keys().next().value;
    if (oldest !== undefined) mcpSitesCache.delete(oldest);
  }
  mcpSitesCache.set(key, { promise, expiresAt: now + MCP_SITES_CACHE_TTL_MS });
  return promise;
}

export function createDbSites(env: Env | undefined): SitesProvider {
  const conn = connectionString(env);
  if (!conn) return emptySites;
  const run = async <T>(label: string, fn: (db: Database) => Promise<T>): Promise<T> => {
    try {
      return await withDbClient(conn, fn, { max: 1 });
    } catch (error) {
      console.error(`[mcp] ${label} failed`, error);
      throw new CatalogError(label, error);
    }
  };
  return {
    configured: true,
    listReferences: () =>
      cachedSiteRead(`${conn}:listReferences`, () =>
        run("listReferences", async (db) => {
          const rows = await db
            .select({ screen: siteScreens, site: sites })
            .from(siteScreens)
            .innerJoin(sites, eq(siteScreens.siteSlug, sites.slug))
            .where(and(eq(siteScreens.referenceStatus, "approved"), eq(sites.archived, false)))
            .orderBy(asc(sites.position), asc(siteScreens.position));
          if (!rows.length) return [];
          const parts = await db
            .select({ part: siteParts, screenSlug: siteScreens.slug })
            .from(siteParts)
            .innerJoin(siteScreens, eq(siteParts.screenId, siteScreens.id))
            .where(
              and(eq(siteParts.status, "approved"), eq(siteScreens.referenceStatus, "approved")),
            )
            .orderBy(asc(siteParts.position));
          return rows.map(({ screen, site }) => ({
            site: { ...toSite(site), position: site.position },
            screen: {
              id: screen.id,
              slug: screen.slug,
              title: screen.title,
              imageLight: screen.imageLight,
              imageDark: screen.imageDark,
              sourceUrl: screen.sourceUrl,
              capturedAt: screen.capturedAt.toISOString(),
              patterns: screen.patterns ?? [],
              mode: screen.mode ?? null,
              density: screen.density ?? null,
              themes: screen.themes ?? [],
              why: screen.why ?? [],
              specs: screen.specs ?? null,
            },
            parts: parts
              .filter((r) => r.part.screenId === screen.id)
              .map((r) => toPart(r.part, r.screenSlug)),
          }));
        }),
      ),
    listSites: () =>
      cachedSiteRead(`${conn}:listSites`, () =>
        run("listSites", async (db) =>
          (
            await db
              .select()
              .from(sites)
              .where(eq(sites.archived, false))
              .orderBy(asc(sites.position), asc(sites.name))
          ).map(toSite),
        ),
      ),
    getSite: (slug) =>
      cachedSiteRead(`${conn}:getSite:${slug}`, () =>
        run("getSite", async (db) => {
          const [site] = await db
            .select()
            .from(sites)
            .where(and(eq(sites.slug, slug), eq(sites.archived, false)))
            .limit(1);
          if (!site) return null;
          const [screens, parts] = await Promise.all([
            db
              .select()
              .from(siteScreens)
              .where(eq(siteScreens.siteSlug, slug))
              .orderBy(asc(siteScreens.position)),
            db
              .select({ part: siteParts, screenSlug: siteScreens.slug })
              .from(siteParts)
              .innerJoin(siteScreens, eq(siteParts.screenId, siteScreens.id))
              .where(and(eq(siteParts.siteSlug, slug), eq(siteParts.status, "approved")))
              .orderBy(asc(siteScreens.position), asc(siteParts.position)),
          ]);
          return {
            site: toSite(site),
            screens: screens.map((s) => ({
              id: s.id,
              slug: s.slug,
              title: s.title,
              imageLight: s.imageLight,
              imageDark: s.imageDark,
              sourceUrl: s.sourceUrl,
              capturedAt: s.capturedAt.toISOString(),
            })),
            parts: parts.map((r) => toPart(r.part, r.screenSlug)),
          };
        }),
      ),
    partsOfType: (type, limit) =>
      cachedSiteRead(`${conn}:partsOfType:${type}:${limit}`, () =>
        run("partsOfType", async (db) => {
          const rows = await db
            .select({ part: siteParts, screenSlug: siteScreens.slug, site: sites })
            .from(siteParts)
            .innerJoin(siteScreens, eq(siteParts.screenId, siteScreens.id))
            .innerJoin(sites, eq(siteParts.siteSlug, sites.slug))
            .where(
              and(
                eq(siteParts.componentType, type),
                eq(siteParts.status, "approved"),
                eq(sites.archived, false),
              ),
            )
            .orderBy(asc(sites.position), asc(siteScreens.position), asc(siteParts.position))
            .limit(limit);
          return rows.map((r) => ({ site: toSite(r.site), part: toPart(r.part, r.screenSlug) }));
        }),
      ),
  };
}

export interface MemorySitesData {
  sites: (SiteRecord & { archived?: boolean; position?: number })[];
  screens: (ScreenRecord & {
    siteSlug: string;
    reference?: Omit<ReferenceRecord["screen"], keyof ScreenRecord> & {
      status: "draft" | "approved" | "hidden";
    };
  })[];
  parts: (PartRecord & { status: "draft" | "approved" | "hidden" })[];
}

/** In-memory provider with the same visibility rules (tests, local experiments). */
export function createMemorySites(data: MemorySitesData): SitesProvider {
  const live = data.sites.filter((s) => !s.archived);
  const visible = (p: MemorySitesData["parts"][number]) =>
    p.status === "approved" && live.some((s) => s.slug === p.siteSlug);
  const strip = ({ status: _status, ...p }: MemorySitesData["parts"][number]): PartRecord => p;
  const site = (s: MemorySitesData["sites"][number]): SiteRecord => {
    const { archived: _archived, position: _position, ...rest } = s;
    return rest;
  };
  const screenOnly = ({
    siteSlug: _siteSlug,
    reference: _reference,
    ...rest
  }: MemorySitesData["screens"][number]): ScreenRecord => rest;
  return {
    configured: true,
    listReferences: async () =>
      live
        .map((s, i) => ({ s, i }))
        .sort((a, b) => (a.s.position ?? a.i) - (b.s.position ?? b.i))
        .flatMap(({ s, i }) =>
          data.screens.flatMap((screen) => {
            if (screen.siteSlug !== s.slug || screen.reference?.status !== "approved") return [];
            const { status: _status, ...reference } = screen.reference;
            return [
              {
                site: { ...site(s), position: s.position ?? i },
                screen: { ...screenOnly(screen), ...reference },
                parts: data.parts
                  .filter(
                    (p) => p.siteSlug === s.slug && p.screenSlug === screen.slug && visible(p),
                  )
                  .map(strip),
              },
            ];
          }),
        ),
    listSites: async () => live.map(site),
    getSite: async (slug) => {
      const found = live.find((s) => s.slug === slug);
      if (!found) return null;
      return {
        site: site(found),
        screens: data.screens.filter((s) => s.siteSlug === slug).map(screenOnly),
        parts: data.parts.filter((p) => p.siteSlug === slug && visible(p)).map(strip),
      };
    },
    partsOfType: async (type, limit) =>
      data.parts
        .filter((p) => p.componentType === type && visible(p))
        .slice(0, limit)
        .flatMap((p) => {
          const s = live.find((x) => x.slug === p.siteSlug);
          return s ? [{ site: site(s), part: strip(p) }] : [];
        }),
  };
}

// ---------------------------------------------------------------------------------------------
// Views

export function partUrl(
  siteUrl: string,
  part: Pick<PartRecord, "siteSlug" | "screenSlug" | "slug">,
) {
  return `${siteUrl.replace(/\/+$/, "")}/sites/${encodeURIComponent(part.siteSlug)}?part=${encodeURIComponent(`${part.screenSlug}/${part.slug}`)}`;
}

function claimView(claim: BuiltWithClaim | null) {
  return claim
    ? {
        name: claim.name,
        evidence: BUILT_WITH_LABELS[claim.tag],
        source: claim.url,
        note: claim.note,
      }
    : null;
}

function matchView(c: ComponentRecord, score: number, site: SiteConfig) {
  return {
    id: c.id,
    title: c.title,
    library: c.library,
    licence: c.licence,
    installCmd: c.installCmd,
    similarity: Math.round(score * 100) / 100,
    previewUrl: previewAssetUrl(site.previewOrigin, c.previewPath),
    kesaiUrl: kesaiUrls(site.siteUrl).component(c.lib, c.item),
  };
}

async function resolveMatches(
  part: PartRecord,
  catalog: CatalogProvider,
  site: SiteConfig,
  max = 3,
) {
  const records = await Promise.all(
    part.matches.slice(0, max + 3).map(async (m) => ({ m, c: await catalog.getComponent(m.id) })),
  );
  const found = new Map(records.flatMap(({ m, c }) => (c ? [[m.id, { m, c }] as const] : [])));
  return liveMatches(part.matches, (id) => found.has(id), max).flatMap((m) => {
    const hit = found.get(m.id);
    return hit ? [matchView(hit.c, m.score, site)] : [];
  });
}

async function partView(
  part: PartRecord,
  owner: SiteRecord,
  catalog: CatalogProvider,
  site: SiteConfig,
) {
  const matches = await resolveMatches(part, catalog, site);
  const url = partUrl(site.siteUrl, part);
  return {
    id: part.id,
    site: owner.name,
    label: part.label,
    componentType: part.componentType,
    image: part.crop ? previewAssetUrl(site.previewOrigin, part.crop) : null,
    builtWith: claimView(part.builtWith),
    style: part.notes,
    matches,
    prompt: buildPartPrompt({
      site: owner.name,
      siteUrl: owner.url,
      label: part.label,
      componentType: part.componentType,
      notes: part.notes,
      builtWith: part.builtWith,
      matches: matches.map((m) => ({
        library: m.library,
        title: m.title,
        install: m.installCmd,
        licence: m.licence,
      })),
      kesaiUrl: url,
    }),
    kesaiUrl: url,
  };
}

// ---------------------------------------------------------------------------------------------
// Tools

export const SITE_TOOL_NAMES = ["get_site", "find_components_like"] as const;

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true } as const;
const NOT_CONFIGURED =
  "The Kesai database is not configured on this server (dbConfigured: false), so there are no sites.";

const siteSlugSchema = z
  .string()
  .min(1)
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Site slugs are lower-case-kebab, e.g. `grafana`");

function ok(markdown: string, data: Record<string, unknown>, configured: boolean): CallToolResult {
  const payload = configured ? data : { ...data, dbConfigured: false, note: NOT_CONFIGURED };
  const text = configured ? markdown : `${markdown}\n\n> ${NOT_CONFIGURED}`;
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

function guard<A>(fn: (args: A) => Promise<CallToolResult>) {
  return async (args: A): Promise<CallToolResult> => {
    try {
      return await fn(args);
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Unexpected error.");
    }
  };
}

function matchLine(m: { library: string; title: string; installCmd: string | null; id: string }) {
  return `  - ${m.library} ${m.title} (\`${m.id}\`)${m.installCmd ? ` · \`${m.installCmd}\`` : ""}`;
}

/** Find a part by `<screen>/<part>`, by part slug, or by a words-in-label search. */
export function findPart(parts: readonly PartRecord[], query: string): PartRecord | undefined {
  const q = query.trim().toLowerCase();
  return (
    parts.find((p) => `${p.screenSlug}/${p.slug}` === q) ??
    parts.find((p) => p.slug === q) ??
    parts.find((p) => p.label.toLowerCase() === q) ??
    parts.find((p) => q.split(/\s+/).every((w) => p.label.toLowerCase().includes(w)))
  );
}

export function registerSiteTools(
  server: McpServer,
  deps: { sites: SitesProvider; catalog: CatalogProvider; site: SiteConfig },
): void {
  const { sites: provider, catalog, site } = deps;

  server.registerTool(
    "get_site",
    {
      title: "Get site teardown",
      description:
        "Real product UI broken into parts (Kesai Sites): a product's public screens, each outlined part with its component type, what the product builds it with (Confirmed / Likely / Own design, always with a source) and the closest installable components. Omit `slug` to list every site.",
      inputSchema: {
        slug: siteSlugSchema.optional().describe("Site slug, e.g. `grafana`, `plausible`."),
      },
      annotations: { title: "Get site teardown", ...READ_ONLY, openWorldHint: false },
    },
    guard(async (args) => {
      if (!args.slug) {
        const all = await provider.listSites();
        const list = all.map((s) => ({
          slug: s.slug,
          name: s.name,
          category: siteCategoryLabel(s.category),
          summary: s.summary,
          ossAlternativeTo: s.ossAlternativeTo,
          kesaiUrl: `${site.siteUrl}/sites/${s.slug}`,
        }));
        const md = [
          `${list.length} site teardown${list.length === 1 ? "" : "s"} on Kesai:`,
          ...list.map((s) => `- **${s.name}** (\`${s.slug}\`) · ${s.category} · ${s.kesaiUrl}`),
        ].join("\n");
        return ok(md, { sites: list }, provider.configured);
      }
      const detail = await provider.getSite(args.slug);
      if (!detail) {
        if (!provider.configured)
          return ok(`No site \`${args.slug}\`.`, { slug: args.slug }, false);
        return fail(
          `No site \`${args.slug}\` on Kesai. Call get_site without a slug to list sites.`,
        );
      }
      const parts = await Promise.all(
        detail.parts.map((p) => partView(p, detail.site, catalog, site)),
      );
      const data = {
        slug: detail.site.slug,
        name: detail.site.name,
        url: detail.site.url,
        category: siteCategoryLabel(detail.site.category),
        summary: detail.site.summary,
        ossAlternativeTo: detail.site.ossAlternativeTo,
        builtWith: detail.site.builtWith.map(claimView),
        screens: detail.screens.map((s) => ({
          slug: s.slug,
          title: s.title,
          image: previewAssetUrl(site.previewOrigin, s.imageLight),
          sourceUrl: s.sourceUrl,
          capturedAt: s.capturedAt,
        })),
        parts: parts.map(({ prompt: _prompt, ...p }) => p),
        kesaiUrl: `${site.siteUrl}/sites/${detail.site.slug}`,
        credit: `Screenshots of ${detail.site.name} (${detail.site.url}), cropped and credited. Use them for reference only.`,
      };
      const md = [
        `**${data.name}** — ${data.summary} (${data.kesaiUrl})`,
        data.builtWith.length
          ? `Built with: ${data.builtWith.map((b) => `${b?.name} (${b?.evidence})`).join(", ")}`
          : null,
        "",
        ...parts.flatMap((p) => [
          `- **${p.label}** · ${typeLabel(p.componentType)}${p.builtWith ? ` · ${p.builtWith.name} (${p.builtWith.evidence})` : ""}`,
          ...p.matches.map(matchLine),
        ]),
      ]
        .filter((l) => l !== null)
        .join("\n");
      return ok(md, data, provider.configured);
    }),
  );

  server.registerTool(
    "find_components_like",
    {
      title: "Find components like a real product's UI",
      description:
        "The closest installable components to a part of a real product (e.g. Grafana's time range picker): give `site` + `part`, or just a component `type` to see where real products use it. Returns matches with install commands and licences, the product's own implementation with evidence, and a ready prompt to build it.",
      inputSchema: {
        site: siteSlugSchema.optional().describe("Site slug, e.g. `grafana`."),
        part: z
          .string()
          .min(1)
          .max(80)
          .optional()
          .describe("Part of that site: `<screen>/<part>`, a part slug, or words from its label."),
        type: z
          .string()
          .min(1)
          .max(64)
          .optional()
          .describe("Component type slug, e.g. `date-picker`, `data-table`."),
        limit: z.number().int().min(1).max(10).default(5),
      },
      annotations: { title: "Find components like", ...READ_ONLY, openWorldHint: false },
    },
    guard(async (args) => {
      if (args.site) {
        const detail = await provider.getSite(args.site);
        if (!detail) {
          if (!provider.configured)
            return ok(`No site \`${args.site}\`.`, { site: args.site }, false);
          return fail(
            `No site \`${args.site}\` on Kesai. Call get_site without a slug to list sites.`,
          );
        }
        const type = args.type ? typeSlug(args.type) : undefined;
        let parts = type ? detail.parts.filter((p) => p.componentType === type) : detail.parts;
        if (args.part) {
          const found = findPart(parts, args.part);
          if (!found) {
            return fail(
              `No part "${args.part}" on ${detail.site.name}. Parts: ${detail.parts.map((p) => `${p.screenSlug}/${p.slug} (${p.label})`).join(", ") || "none yet"}.`,
            );
          }
          parts = [found];
        }
        const views = await Promise.all(
          parts.slice(0, args.limit).map((p) => partView(p, detail.site, catalog, site)),
        );
        const md = views
          .flatMap((v) => [
            `**${v.label}** in ${v.site} · ${typeLabel(v.componentType)} (${v.kesaiUrl})`,
            v.builtWith
              ? `Built with ${v.builtWith.name} — ${v.builtWith.evidence}${v.builtWith.source ? ` (${v.builtWith.source})` : ""}`
              : null,
            ...(v.matches.length
              ? ["Closest components:", ...v.matches.map(matchLine)]
              : ["No matching previews yet."]),
            "",
            "Prompt:",
            "```",
            v.prompt,
            "```",
            "",
          ])
          .filter((l) => l !== null)
          .join("\n");
        return ok(
          md || `${detail.site.name} has no approved parts yet.`,
          { parts: views },
          provider.configured,
        );
      }
      if (!args.type) return fail("Give `site` (optionally with `part`), or a component `type`.");
      const type = typeSlug(args.type);
      if (!type) return fail("type must be a component type slug, e.g. `date-picker`.");
      const found = await provider.partsOfType(type, args.limit);
      const views = await Promise.all(
        found.map(({ site: s, part }) => partView(part, s, catalog, site)),
      );
      const md = views.length
        ? [
            `${typeLabel(type)} in real products:`,
            ...views.flatMap((v) => [
              `- **${v.site}: ${v.label}** · ${v.kesaiUrl}`,
              ...v.matches.map(matchLine),
            ]),
          ].join("\n")
        : `No site part of type \`${type}\` yet. Use compare_components to compare ${typeLabel(type).toLowerCase()} components directly.`;
      return ok(md, { type, parts: views }, provider.configured);
    }),
  );
}
