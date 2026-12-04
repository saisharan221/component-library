// Catalog reads from Supabase Postgres (`app` schema) via `withDb()`. Every function degrades
// gracefully: with no DATABASE_URL / HYPERDRIVE binding (local dev, CI, previews) it returns empty
// data instead of throwing, and a failing query is logged and treated the same way.
import { buildPreviewUrl } from "@cc/config";
import {
  ADAPTER_LABELS,
  type Adapter,
  type CompareEntry,
  classifyType,
  displayTitle,
  humanizeSlug,
  ICON_PACK_LIBRARIES,
  isCompareExcluded,
  LEAD_TYPES,
  licenceLabel,
  MIN_STAGE,
  type PreviewFacts,
  TYPE_GROUPS,
  typeLabel,
} from "@cc/core";
import {
  and,
  asc,
  compareSets,
  count,
  type Database,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  items,
  type Library,
  libraries,
  ne,
  or,
  type Preview,
  previews,
  sql,
} from "@cc/db";
import type {
  ExplorerGroup,
  ExplorerType,
  FeatureTourData,
  FeatureTourFact,
  HeroTile,
  LandingStats,
  StripLibrary,
  SwipePair,
  SwipeSide,
} from "../components/landing/types.ts";
import { isDbConfigured, withDb } from "./db.server.ts";
import { EMPTY_FACETS, type LibraryFacets } from "./library-filters.ts";
import { MAX_SHORTLIST } from "./limits.ts";
import { encodePathSegment, encodeSplatPath } from "./seo.ts";
import { TtlCache } from "./ttl-cache.ts";

/** Per-isolate cache TTLs for read-only catalog data (catalog updates weekly or on deploy). */
const CATALOG_TTL_MS = 10 * 60_000;
const LIST_TTL_MS = 5 * 60_000;
const SEARCH_TTL_MS = 2 * 60_000;
const SITEMAP_TTL_MS = 15 * 60_000;

const overviewCache = new TtlCache<OverviewStats>({
  ttlMs: CATALOG_TTL_MS,
  maxEntries: 2,
  shouldCache: (v) => v.libraries > 0 || v.previews > 0,
});
const compareSetsCache = new TtlCache<CompareSetSummary[]>({
  ttlMs: CATALOG_TTL_MS,
  maxEntries: 2,
  shouldCache: (v) => v.length > 0,
});
const comparePageCache = new TtlCache<ComparePageData | null>({
  ttlMs: CATALOG_TTL_MS,
  maxEntries: 64,
  shouldCache: (v) => v !== null,
});
const librariesListCache = new TtlCache<LibrarySummary[]>({
  ttlMs: LIST_TTL_MS,
  maxEntries: 64,
  shouldCache: (v) => v.length > 0,
});
const libraryDetailCache = new TtlCache<LibraryDetail | null>({
  ttlMs: CATALOG_TTL_MS,
  maxEntries: 128,
  shouldCache: (v) => v !== null,
});
const componentDetailCache = new TtlCache<ComponentDetail | null>({
  ttlMs: CATALOG_TTL_MS,
  maxEntries: 256,
  shouldCache: (v) => v !== null,
});
const searchCache = new TtlCache<SearchHit[]>({
  ttlMs: SEARCH_TTL_MS,
  maxEntries: 128,
});
const sitemapCache = new TtlCache<SitemapEntry[]>({
  ttlMs: SITEMAP_TTL_MS,
  maxEntries: 2,
  shouldCache: (v) => v.length > 0,
});
const chromeTtlCache = new TtlCache<ChromeSummary>({
  ttlMs: CATALOG_TTL_MS,
  maxEntries: 2,
  shouldCache: (v) => v.libraryCount > 0 || v.previewCount > 0,
});
const landingCache = new TtlCache<LandingData>({
  ttlMs: CATALOG_TTL_MS,
  maxEntries: 2,
  shouldCache: (v) => v.dbConfigured && (v.stats.libraries > 0 || v.stats.previews > 0),
});
const compareHubCache = new TtlCache<CompareHubSet[]>({
  ttlMs: CATALOG_TTL_MS,
  maxEntries: 2,
  shouldCache: (v) => v.length > 0,
});
const navTtlCache = new TtlCache<CatalogNavType[]>({
  ttlMs: CATALOG_TTL_MS,
  maxEntries: 2,
  shouldCache: (v) => v.length > 0,
});
const facetsTtlCache = new TtlCache<LibraryFacets>({
  ttlMs: CATALOG_TTL_MS,
  maxEntries: 2,
  shouldCache: (v) => v.total > 0,
});
const componentTypesCache = new TtlCache<ComponentTypeSummary[]>({
  ttlMs: CATALOG_TTL_MS,
  maxEntries: 2,
  shouldCache: (v) => v.length > 0,
});
const componentTypePageCache = new TtlCache<ComponentTypePageData | null>({
  ttlMs: CATALOG_TTL_MS,
  maxEntries: 64,
  shouldCache: (v) => v !== null,
});

import { site } from "./site.ts";
import { searchSites } from "./sites.server.ts";

// ---------------------------------------------------------------------------------------------
// Shapes returned to routes (all JSON-serialisable).

export interface CompareSetSummary {
  type: string;
  label: string;
  libraryCount: number;
  entryCount: number;
  adapters: string[];
  updatedAt: string;
}

export interface LibrarySummary {
  slug: string;
  name: string;
  description: string | null;
  adapter: Library["adapter"];
  adapterLabel: string;
  framework: string | null;
  featured: boolean;
  licence: string;
  licenceClass: Library["licenceClass"];
  pricing: string | null;
  author: string | null;
  homepage: string | null;
  repo: string | null;
  stars: number | null;
  itemCount: number;
  previewCount: number;
  logo: string | null;
  archived: boolean;
}

export interface LibraryItemRow {
  id: string;
  name: string;
  title: string;
  componentType: string | null;
  role: string | null;
  installCmd: string | null;
  fileCount: number;
}

export interface OverviewStats {
  libraries: number;
  items: number;
  previews: number;
  compareSets: number;
  featuredSets: CompareSetSummary[];
  featuredLibraries: LibrarySummary[];
  /** A small live comparison for the landing page, when previews exist. */
  stage: { type: string; label: string; libraryCount: number; entries: CompareEntry[] } | null;
}

export interface ComparePageData {
  type: string;
  label: string;
  libraryCount: number;
  entries: CompareEntry[];
  siblings: CompareSetSummary[];
}

export interface LibraryDetail {
  library: LibrarySummary;
  previews: CompareEntry[];
  items: LibraryItemRow[];
  compareTypes: { type: string; label: string }[];
}

export interface ComponentDetail {
  entry: CompareEntry;
  description: string | null;
  componentType: string;
  typeLabel: string;
  library: LibrarySummary | null;
  compareCount: number;
  sameType: CompareEntry[];
  others: CompareEntry[];
}

export type SearchKind = "compare" | "library" | "component" | "site";

export interface SearchHit {
  id: string;
  kind: SearchKind;
  title: string;
  sub: string;
  url: string;
  /** Library hits only: measured live previews (0 means the library is indexed only). */
  previewCount?: number;
  /** Library hits only: true when the library has at least one live preview. */
  hasPreviews?: boolean;
  /** Site hits only: the product's own icon. */
  logo?: { url: string; tone: "dark" | "light" | null } | null;
}

export interface SitemapEntry {
  path: string;
  lastmod: string | null;
}

export interface LibraryFilters {
  q?: string;
  adapter?: string;
  licenceClass?: string;
  limit?: number;
}

// ---------------------------------------------------------------------------------------------
// Helpers

/** Run a query, returning `fallback` when the DB is not configured or the query fails. */
async function query<T>(label: string, fallback: T, fn: (db: Database) => Promise<T>): Promise<T> {
  try {
    return (await withDb(fn)) ?? fallback;
  } catch (error) {
    console.error(`[catalog] ${label} failed`, error);
    return fallback;
  }
}

const EMPTY_FACTS: PreviewFacts = {
  primitives: [],
  engines: [],
  packages: [],
  versions: {},
  filesAdded: 0,
};

const PREVIEW_ORIGIN_PARSED = new URL(site.PREVIEW_ORIGIN).origin;

/** Absolute URL on the preview origin, or "" when the path is missing or escapes the origin. */
export function previewAsset(path: string | null | undefined): string {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) {
    try {
      const parsed = new URL(path);
      return parsed.origin === PREVIEW_ORIGIN_PARSED ? parsed.toString() : "";
    } catch {
      return "";
    }
  }
  try {
    return buildPreviewUrl(site.PREVIEW_ORIGIN, path);
  } catch {
    return "";
  }
}

function libraryLicence(lib: Pick<Library, "licence" | "licenceName" | "licenceClass">): string {
  return licenceLabel({
    licence: lib.licence ?? "",
    licenceName: lib.licenceName,
    licenceClass: lib.licenceClass,
  });
}

export function componentPath(lib: string, item: string): string {
  return `/c/${encodePathSegment(lib)}/${encodeSplatPath(item)}`;
}

/**
 * Swap a closed-state thumbnail/card path for its open-state sibling (`-open-`) when `autoOpen`
 * is true. `open-thumbs.mjs` writes `<base>-open-{light,dark}.webp` and
 * `<base>-open-card-{light,dark}.webp` alongside the closed captures.
 */
export function openThumbPath(
  path: string | null | undefined,
  autoOpen: boolean,
  mode: "light" | "dark",
  card = false,
): string | null {
  if (!path) return null;
  if (!autoOpen) return path;
  const suffix = card ? `-card-${mode}.webp` : `-${mode}.webp`;
  const openSuffix = card ? `-open-card-${mode}.webp` : `-open-${mode}.webp`;
  if (path.endsWith(openSuffix)) return path;
  if (path.endsWith(suffix)) return `${path.slice(0, -suffix.length)}${openSuffix}`;
  return path;
}

/** A `previews` row (plus its library, when joined) → the serialisable compare tile shape. */
export function toEntry(p: Preview, lib: Library | null): CompareEntry {
  const credit = p.credit;
  const desktopHeight = p.autoOpen
    ? Math.max(p.heightDesktop ?? MIN_STAGE, 480)
    : (p.heightDesktop ?? MIN_STAGE);
  return {
    id: p.id,
    lib: p.librarySlug,
    item: p.itemName,
    title: displayTitle(p.title, p.itemName),
    library: credit?.library ?? lib?.name ?? humanizeSlug(p.librarySlug),
    libraryUrl: `/libraries/${encodePathSegment(p.librarySlug)}`,
    componentUrl: componentPath(p.librarySlug, p.itemName),
    homepage: credit?.sourceUrl ?? lib?.homepage ?? null,
    author: credit?.author ?? lib?.author ?? null,
    licence: lib ? libraryLicence(lib) : (credit?.licence ?? "Licence not stated"),
    adapter: p.adapter,
    adapterLabel: ADAPTER_LABELS[p.adapter] ?? p.adapter,
    facts: { ...EMPTY_FACTS, ...(p.facts ?? {}) },
    sizeKB: p.sizeIncrementalGzipKb ?? p.sizeTotalGzipKb ?? null,
    install: p.installCmd ?? "",
    path: previewAsset(p.previewPath),
    sourceFile: previewAsset(p.sourceFile),
    thumbs: {
      light: previewAsset(openThumbPath(p.thumbLight, p.autoOpen, "light")),
      dark: previewAsset(
        openThumbPath(p.thumbDark, p.autoOpen, "dark") ??
          openThumbPath(p.thumbLight, p.autoOpen, "light"),
      ),
      phone: previewAsset(p.thumbPhone ?? p.thumbLight),
    },
    height: {
      desktop: desktopHeight,
      phone: p.heightPhone ?? p.heightDesktop ?? MIN_STAGE,
    },
    featured: lib?.featured ?? false,
    autoOpen: p.autoOpen,
    ...(p.tone ? { tone: p.tone } : {}),
    logo: previewAsset(lib?.logoUrl) || null,
  };
}

function toLibrarySummary(lib: Library, previewCount = 0): LibrarySummary {
  return {
    slug: lib.slug,
    name: lib.name,
    description: lib.description,
    adapter: lib.adapter,
    adapterLabel: ADAPTER_LABELS[lib.adapter] ?? lib.adapter,
    framework: lib.framework,
    featured: lib.featured,
    licence: libraryLicence(lib),
    licenceClass: lib.licenceClass,
    pricing: lib.pricing,
    author: lib.author,
    homepage: lib.homepage,
    repo: lib.repo,
    stars: lib.stars,
    itemCount: lib.itemCount,
    previewCount,
    logo: previewAsset(lib.logoUrl) || null,
    archived: lib.archived,
  };
}

function toSetSummary(set: typeof compareSets.$inferSelect): CompareSetSummary {
  return {
    type: set.type,
    label: set.label || typeLabel(set.type),
    libraryCount: set.libraryCount,
    entryCount: set.entryIds.length,
    adapters: set.adapters,
    updatedAt: set.updatedAt.toISOString(),
  };
}

/** LEAD_TYPES first (in their order), then the widest comparisons. */
function rankSets(sets: CompareSetSummary[]): CompareSetSummary[] {
  const lead = (type: string) => {
    const i = LEAD_TYPES.indexOf(type);
    return i === -1 ? Number.POSITIVE_INFINITY : i;
  };
  return [...sets].sort(
    (a, b) =>
      lead(a.type) - lead(b.type) ||
      b.libraryCount - a.libraryCount ||
      a.label.localeCompare(b.label),
  );
}

/** Escape `%`, `_` and `\` for a literal ILIKE match. */
function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

async function previewCounts(db: Database, slugs?: string[]): Promise<Map<string, number>> {
  const rows = await db
    .select({ slug: previews.librarySlug, n: count() })
    .from(previews)
    .where(slugs?.length ? inArray(previews.librarySlug, slugs) : undefined)
    .groupBy(previews.librarySlug);
  return new Map(rows.map((r) => [r.slug, Number(r.n)]));
}

/** Previews (with libraries) for the given ids, returned in the ids' order. */
async function entriesByIds(db: Database, ids: readonly string[]): Promise<CompareEntry[]> {
  if (!ids.length) return [];
  const rows = await db
    .select({ preview: previews, library: libraries })
    .from(previews)
    .leftJoin(libraries, eq(previews.librarySlug, libraries.slug))
    .where(inArray(previews.id, [...ids]));
  const byId = new Map(rows.map((r) => [r.preview.id, toEntry(r.preview, r.library)]));
  return ids.flatMap((id) => {
    const entry = byId.get(id);
    return entry ? [entry] : [];
  });
}

/** Previews of one type, featured libraries first, then by ranking. */
async function entriesOfType(
  db: Database,
  type: string,
  limit: number,
  excludeLib?: string,
): Promise<CompareEntry[]> {
  const rows = await db
    .select({ preview: previews, library: libraries })
    .from(previews)
    .leftJoin(libraries, eq(previews.librarySlug, libraries.slug))
    .where(
      excludeLib
        ? and(eq(previews.componentType, type), ne(previews.librarySlug, excludeLib))
        : eq(previews.componentType, type),
    )
    .orderBy(desc(libraries.featured), desc(libraries.rankingScore), asc(previews.id))
    .limit(limit);
  return rows.map((r) => toEntry(r.preview, r.library));
}

function onePerLibrary(entries: CompareEntry[], max: number): CompareEntry[] {
  const seen = new Set<string>();
  return entries.filter((e) => !seen.has(e.lib) && seen.add(e.lib)).slice(0, max);
}

// ---------------------------------------------------------------------------------------------
// Public API

const EMPTY_OVERVIEW: OverviewStats = {
  libraries: 0,
  items: 0,
  previews: 0,
  compareSets: 0,
  featuredSets: [],
  featuredLibraries: [],
  stage: null,
};

export function getOverviewStats(): Promise<OverviewStats> {
  if (!isDbConfigured()) return Promise.resolve(EMPTY_OVERVIEW);
  return overviewCache.getOrLoad("overview", () =>
    query("getOverviewStats", EMPTY_OVERVIEW, async (db) => {
      const [[libCount], [itemCount], [previewCount], sets, featuredLibs] = await Promise.all([
        db.select({ n: count() }).from(libraries),
        db.select({ n: count() }).from(items),
        db.select({ n: count() }).from(previews),
        db.select().from(compareSets),
        db
          .select()
          .from(libraries)
          .where(eq(libraries.archived, false))
          .orderBy(desc(libraries.featured), desc(libraries.rankingScore), asc(libraries.name))
          .limit(8),
      ]);
      const ranked = rankSets(sets.map(toSetSummary));
      const counts = await previewCounts(
        db,
        featuredLibs.map((l) => l.slug),
      );

      let stage: OverviewStats["stage"] = null;
      const stageSet = ranked.find((s) => s.entryCount >= 2);
      const stageRow = stageSet && sets.find((s) => s.type === stageSet.type);
      if (stageSet && stageRow) {
        const entries = await entriesByIds(db, stageRow.entryIds.slice(0, 4));
        if (entries.length) {
          stage = {
            type: stageSet.type,
            label: stageSet.label,
            libraryCount: stageSet.libraryCount,
            entries,
          };
        }
      }

      return {
        libraries: Number(libCount?.n ?? 0),
        items: Number(itemCount?.n ?? 0),
        previews: Number(previewCount?.n ?? 0),
        compareSets: sets.length,
        featuredSets: ranked.slice(0, 8),
        featuredLibraries: featuredLibs.map((l) => toLibrarySummary(l, counts.get(l.slug) ?? 0)),
        stage,
      };
    }),
  );
}

export function listCompareSets(): Promise<CompareSetSummary[]> {
  if (!isDbConfigured()) return Promise.resolve([]);
  return compareSetsCache.getOrLoad("sets", () =>
    query("listCompareSets", [], async (db) => {
      const sets = await db.select().from(compareSets);
      return rankSets(sets.map(toSetSummary));
    }),
  );
}

export function getComparePageData(type: string): Promise<ComparePageData | null> {
  if (!isDbConfigured()) return Promise.resolve(null);
  return comparePageCache.getOrLoad(type, () =>
    query("getComparePageData", null, async (db) => {
      const [set] = await db.select().from(compareSets).where(eq(compareSets.type, type)).limit(1);
      const rawEntries = set
        ? await entriesByIds(db, set.entryIds)
        : await entriesOfType(db, type, 48);
      // Filter out pure icon/logo packs, standalone SVG icons, and YouTube hero video lightboxes
      // immediately at read time, even before the next full registry rebuild re-ingests compare_sets.
      const entries = rawEntries.filter(
        (e) => !isCompareExcluded({ name: e.item, title: e.title }, type, e.lib),
      );
      if (!set && !entries.length) return null;
      const siblings = (await db.select().from(compareSets))
        .filter((s) => s.type !== type)
        .map(toSetSummary);
      return {
        type,
        label: set?.label || typeLabel(type),
        libraryCount: new Set(entries.map((e) => e.lib)).size || set?.libraryCount || 0,
        entries,
        siblings: rankSets(siblings),
      };
    }),
  );
}

export function listLibraries(filters: LibraryFilters = {}): Promise<LibrarySummary[]> {
  if (!isDbConfigured()) return Promise.resolve([]);
  const key = JSON.stringify([
    filters.q?.trim().toLowerCase() ?? "",
    filters.adapter ?? "",
    filters.licenceClass ?? "",
    filters.limit ?? 1000,
  ]);
  return librariesListCache.getOrLoad(key, () =>
    query("listLibraries", [], async (db) => {
      const conditions = [];
      const q = filters.q?.trim();
      if (q) {
        const pattern = likePattern(q);
        conditions.push(
          or(
            ilike(libraries.name, pattern),
            ilike(libraries.slug, pattern),
            ilike(libraries.description, pattern),
          ),
        );
      }
      if (filters.adapter)
        conditions.push(eq(libraries.adapter, filters.adapter as Library["adapter"]));
      if (filters.licenceClass) {
        conditions.push(
          eq(libraries.licenceClass, filters.licenceClass as Library["licenceClass"]),
        );
      }
      const rows = await db
        .select()
        .from(libraries)
        .where(conditions.length ? and(...conditions) : undefined)
        .orderBy(desc(libraries.featured), desc(libraries.rankingScore), asc(libraries.name))
        .limit(Math.min(Math.max(filters.limit ?? 1000, 1), 1000));
      const counts = await previewCounts(db);
      return rows.map((l) => toLibrarySummary(l, counts.get(l.slug) ?? 0));
    }),
  );
}

export function getLibraryDetail(slug: string): Promise<LibraryDetail | null> {
  if (!isDbConfigured()) return Promise.resolve(null);
  return libraryDetailCache.getOrLoad(slug, () =>
    query("getLibraryDetail", null, async (db) => {
      const [lib] = await db.select().from(libraries).where(eq(libraries.slug, slug)).limit(1);
      if (!lib) return null;
      const [previewRows, itemRows, sets] = await Promise.all([
        db
          .select()
          .from(previews)
          .where(eq(previews.librarySlug, slug))
          .orderBy(asc(previews.componentType), asc(previews.itemName)),
        db
          .select()
          .from(items)
          .where(eq(items.librarySlug, slug))
          .orderBy(asc(items.componentType), asc(items.name))
          .limit(200),
        db.select({ type: compareSets.type, label: compareSets.label }).from(compareSets),
      ]);
      const entries = previewRows.map((p) => toEntry(p, lib));
      const types = new Set(previewRows.map((p) => p.componentType));
      return {
        library: toLibrarySummary(lib, entries.length),
        previews: entries,
        items: itemRows.map((i) => ({
          id: i.id,
          name: i.name,
          title: displayTitle(i.title, i.name),
          componentType: i.componentType,
          role: i.role,
          installCmd: i.installCmd,
          fileCount: i.fileCount,
        })),
        compareTypes: sets
          .filter((s) => types.has(s.type))
          .map((s) => ({ type: s.type, label: s.label || typeLabel(s.type) })),
      };
    }),
  );
}

export function getComponentDetail(lib: string, item: string): Promise<ComponentDetail | null> {
  if (!isDbConfigured()) return Promise.resolve(null);
  return componentDetailCache.getOrLoad(`${lib}/${item}`, () =>
    query("getComponentDetail", null, async (db) => {
      const [row] = await db
        .select({ preview: previews, library: libraries })
        .from(previews)
        .leftJoin(libraries, eq(previews.librarySlug, libraries.slug))
        .where(and(eq(previews.librarySlug, lib), eq(previews.itemName, item)))
        .limit(1);
      if (!row) return null;
      const p = row.preview;
      const [set] = await db
        .select()
        .from(compareSets)
        .where(eq(compareSets.type, p.componentType))
        .limit(1);
      const [setEntries, sameTypeRest, otherRows] = await Promise.all([
        set ? entriesByIds(db, set.entryIds.slice(0, 24)) : Promise.resolve([]),
        p.componentType === "other"
          ? Promise.resolve([])
          : entriesOfType(db, p.componentType, 24, lib),
        db
          .select()
          .from(previews)
          .where(and(eq(previews.librarySlug, lib), ne(previews.id, p.id)))
          .orderBy(asc(previews.itemName))
          .limit(3),
      ]);
      const sameType = onePerLibrary(
        [...setEntries, ...sameTypeRest].filter((e) => e.lib !== lib),
        3,
      );
      return {
        entry: toEntry(p, row.library),
        description: p.description,
        componentType: p.componentType,
        typeLabel: typeLabel(p.componentType),
        library: row.library ? toLibrarySummary(row.library) : null,
        compareCount: set ? set.entryIds.filter((id) => id !== p.id).length : 0,
        sameType,
        others: otherRows.map((o) => toEntry(o, row.library)),
      };
    }),
  );
}

export function getPreviewsByIds(ids: readonly string[]): Promise<CompareEntry[]> {
  const clean = [...new Set(ids.filter((id) => typeof id === "string" && id.length > 0))].slice(
    0,
    MAX_SHORTLIST,
  );
  if (!clean.length) return Promise.resolve([]);
  return query("getPreviewsByIds", [], (db) => entriesByIds(db, clean));
}

const SEARCH_LIMIT = 20;
/** How many matching libraries are read before tiering, so live ones are never crowded out. */
const SEARCH_LIBRARY_POOL = 24;

/** `"1 live preview"` / `"12 live previews"`. */
function livePreviewsLabel(n: number): string {
  return `${n.toLocaleString("en")} live ${n === 1 ? "preview" : "previews"}`;
}

/**
 * Catalog search for ⌘K, `/search`, `/api/search` and `/.well-known/search`. Hits come back in
 * four tiers: comparisons, live components, libraries with live previews, then libraries that are
 * only indexed (their `sub` says so, so nobody opens an empty demo by surprise).
 */
export function searchCatalog(raw: string, limit = SEARCH_LIMIT): Promise<SearchHit[]> {
  const term = raw.trim().slice(0, 64);
  if (!term || !isDbConfigured()) return Promise.resolve([]);
  const max = Math.max(1, Math.min(Math.floor(limit), 60));
  return searchCache.getOrLoad(`${term.toLowerCase()}:${max}`, () =>
    searchCatalogUncached(term, max),
  );
}

function searchCatalogUncached(term: string, max: number): Promise<SearchHit[]> {
  const pattern = likePattern(term);
  // Words people use for a type ("command palette", "snackbar", "date range") find its comparison.
  const synonym = classifyType({ name: term });
  const synonymTypes =
    synonym === "other"
      ? []
      : synonym === "date-range-picker"
        ? ["date-range-picker", "date-picker"]
        : [synonym];
  return query("searchCatalog", [], async (db) => {
    const [setRows, libRows, previewRows] = await Promise.all([
      db
        .select()
        .from(compareSets)
        .where(
          or(
            ilike(compareSets.label, pattern),
            ilike(compareSets.type, pattern),
            synonymTypes.length ? inArray(compareSets.type, synonymTypes) : undefined,
          ),
        )
        .orderBy(desc(compareSets.libraryCount))
        .limit(max >= 30 ? 8 : 4),
      db
        .select()
        .from(libraries)
        .where(
          or(
            ilike(libraries.name, pattern),
            ilike(libraries.slug, pattern),
            ilike(libraries.description, pattern),
          ),
        )
        // Live libraries first in SQL too, so a broad query never trims them out of the pool.
        .orderBy(
          desc(
            sql<boolean>`exists (select 1 from ${previews} where ${previews.librarySlug} = ${libraries.slug})`,
          ),
          desc(libraries.featured),
          desc(libraries.rankingScore),
          asc(libraries.name),
        )
        .limit(Math.max(SEARCH_LIBRARY_POOL, max)),
      db
        .select({ preview: previews, libraryName: libraries.name })
        .from(previews)
        .leftJoin(libraries, eq(previews.librarySlug, libraries.slug))
        .where(
          or(
            ilike(previews.title, pattern),
            ilike(previews.itemName, pattern),
            ilike(previews.componentType, pattern),
          ),
        )
        .orderBy(desc(libraries.featured), desc(libraries.rankingScore), asc(previews.id))
        .limit(max),
    ]);
    const counts = libRows.length
      ? await previewCounts(
          db,
          libRows.map((l) => l.slug),
        )
      : new Map<string, number>();
    // Stable sort: live libraries first, keeping featured + ranking order within each tier.
    const rankedLibs = libRows
      .map((l, i) => ({ l, i, n: counts.get(l.slug) ?? 0 }))
      .sort((a, b) => Number(b.n > 0) - Number(a.n > 0) || a.i - b.i);
    const libraryHit = ({ l, n }: { l: Library; n: number }): SearchHit => ({
      id: `library:${l.slug}`,
      kind: "library",
      title: l.name,
      sub: [
        n > 0 ? livePreviewsLabel(n) : "Indexed only",
        ADAPTER_LABELS[l.adapter],
        libraryLicence(l),
      ]
        .filter(Boolean)
        .join(" · "),
      url: `/libraries/${encodePathSegment(l.slug)}`,
      previewCount: n,
      hasPreviews: n > 0,
    });
    const hits: SearchHit[] = [
      ...setRows.map(
        (s): SearchHit => ({
          id: `compare:${s.type}`,
          kind: "compare",
          title: s.label || typeLabel(s.type),
          sub: `${s.libraryCount} libraries side by side`,
          url: `/compare/${encodePathSegment(s.type)}`,
        }),
      ),
      ...previewRows.map(
        ({ preview: p, libraryName }): SearchHit => ({
          id: `component:${p.id}`,
          kind: "component",
          title: displayTitle(p.title, p.itemName),
          sub: `${libraryName ?? humanizeSlug(p.librarySlug)} · ${typeLabel(p.componentType)}`,
          url: componentPath(p.librarySlug, p.itemName),
        }),
      ),
      ...rankedLibs.filter((r) => r.n > 0).map(libraryHit),
      ...rankedLibs.filter((r) => r.n === 0).map(libraryHit),
    ];
    // Sites run on their own connection and swallow their own errors (no sites tables yet).
    const siteHits = await searchSites(term, max >= 30 ? 8 : 4);
    return balanceHits([...hits, ...siteHits.map((h): SearchHit => ({ ...h, kind: "site" }))], max);
  });
}

/**
 * Trim tiered hits to `max` without letting one kind crowd out the rest: each kind keeps a fair
 * share first, then leftover room goes back in tier order. The tier order is preserved.
 */
function balanceHits(hits: SearchHit[], max: number): SearchHit[] {
  if (hits.length <= max) return hits;
  const kinds: SearchKind[] = ["compare", "component", "library", "site"];
  const byKind = new Map(kinds.map((k) => [k, hits.filter((h) => h.kind === k)]));
  const share = Math.max(1, Math.floor(max / kinds.length));
  const keep = new Set<string>();
  for (const k of kinds) for (const h of (byKind.get(k) ?? []).slice(0, share)) keep.add(h.id);
  for (const h of hits) {
    if (keep.size >= max) break;
    keep.add(h.id);
  }
  return hits.filter((h) => keep.has(h.id)).slice(0, max);
}

export function getSitemapEntries(): Promise<SitemapEntry[]> {
  if (!isDbConfigured()) return Promise.resolve([]);
  return sitemapCache.getOrLoad("sitemap", () =>
    query("getSitemapEntries", [], async (db) => {
      const [setRows, libRows, previewRows] = await Promise.all([
        db.select({ type: compareSets.type, updatedAt: compareSets.updatedAt }).from(compareSets),
        db
          .select({ slug: libraries.slug, updatedAt: libraries.updatedAt })
          .from(libraries)
          .where(eq(libraries.archived, false)),
        db
          .select({
            lib: previews.librarySlug,
            item: previews.itemName,
            type: previews.componentType,
            updatedAt: previews.updatedAt,
          })
          .from(previews)
          .limit(20_000),
      ]);
      const typeLastmod = new Map<string, string>();
      for (const row of previewRows) {
        if (!/^[a-z0-9-]{1,80}$/.test(row.type) || row.type === "other") continue;
        const iso = row.updatedAt.toISOString();
        const prev = typeLastmod.get(row.type);
        if (!prev || iso > prev) typeLastmod.set(row.type, iso);
      }
      return [
        ...setRows.map((s) => ({
          path: `/compare/${encodePathSegment(s.type)}`,
          lastmod: s.updatedAt.toISOString(),
        })),
        ...[...typeLastmod.entries()].map(([type, lastmod]) => ({
          path: `/components/${encodePathSegment(type)}`,
          lastmod,
        })),
        ...libRows.map((l) => ({
          path: `/libraries/${encodePathSegment(l.slug)}`,
          lastmod: l.updatedAt.toISOString(),
        })),
        ...previewRows.map((p) => ({
          path: componentPath(p.lib, p.item),
          lastmod: p.updatedAt.toISOString(),
        })),
      ];
    }),
  );
}

// ---------------------------------------------------------------------------------------------
// Chrome, landing and browse queries. Each runs inside ONE `withDb()` connection (via `query`),
// fanning out with `Promise.all`, and reads only the narrow columns it needs.

/** A preview as a picture: enough for collages, hero walls and explorers. */
export interface PreviewTile {
  id: string;
  library: string;
  title: string;
  href: string;
  /** Card image (falls back to the light thumbnail) on the preview origin. */
  cardLight: string;
  /** The preview's light-mode background, so a tile never shows a band around its image. */
  toneLight: string;
}

export interface ChromeSummary {
  libraryCount: number;
  previewCount: number;
  /** Distinct libraries with at least one live preview. */
  previewLibraryCount: number;
  compareSetCount: number;
  popularSets: { type: string; label: string }[];
  topLibraries: { slug: string; name: string }[];
  /** Most recent catalog update (ISO), or null with no data. */
  updatedAt: string | null;
}

/** Everything the home route renders. Section shapes come from the landing components' own
 *  prop types, so the loader result passes straight through with no mapping. */
export interface LandingData {
  dbConfigured: boolean;
  stats: LandingStats;
  heroTiles: HeroTile[];
  stage: { type: string; label: string; totalCount: number; entries: CompareEntry[] } | null;
  wallLibraries: StripLibrary[];
  swipePairs: SwipePair[];
  explorerGroups: ExplorerGroup[];
  featureTour: FeatureTourData;
}

export interface CompareHubSet extends CompareSetSummary {
  tiles: { id: string; library: string; cardLight: string; toneLight: string }[];
}

export interface ComponentTypeSummary {
  type: string;
  label: string;
  libraryCount: number;
  itemCount: number;
  previewCount: number;
  /** True when a curated compare page exists for this type. */
  hasCompare: boolean;
  tiles: PreviewTile[];
}

export interface ComponentTypePageData {
  type: string;
  label: string;
  libraryCount: number;
  itemCount: number;
  previewCount: number;
  /** Entries on the compare page, or 0 when the type has none. */
  compareCount: number;
  entries: CompareEntry[];
  adapters: { adapter: Adapter; label: string; count: number }[];
  /** Headless primitives the previews build on, most used first. */
  primitives: { name: string; count: number }[];
}

const TILE_COLUMNS = {
  id: previews.id,
  lib: previews.librarySlug,
  item: previews.itemName,
  title: previews.title,
  componentType: previews.componentType,
  previewPath: previews.previewPath,
  cardLight: previews.cardLight,
  thumbLight: previews.thumbLight,
  tone: previews.tone,
  heightDesktop: previews.heightDesktop,
  autoOpen: previews.autoOpen,
  creditLibrary: sql<string | null>`${previews.credit} ->> 'library'`,
} as const;

interface TileRow {
  id: string;
  lib: string;
  item: string;
  title: string;
  componentType: string;
  previewPath: string;
  cardLight: string | null;
  thumbLight: string | null;
  tone: { light: string; dark: string } | null;
  heightDesktop: number | null;
  autoOpen: boolean;
  creditLibrary: string | null;
}

interface LibraryLite {
  slug: string;
  name: string;
  logoUrl: string | null;
  featured: boolean;
  rankingScore: number;
}

/** Icon packs and logo sets file their glyphs under many types; as a picture of "a dialog" they mislead. */
const GLYPH_LIBS = new Set([...ICON_PACK_LIBRARIES, "animate-ui", "000h-cojeev"]);

/** Relative luminance of a `#rrggbb` tone (1 when unknown, so missing tones never exclude). */
function lightness(hex: string | undefined): number {
  const m = hex?.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return 1;
  const [r = 0, g = 0, b = 0] = m.slice(1).map((h) => Number.parseInt(h, 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function tileImage(row: Pick<TileRow, "cardLight" | "thumbLight" | "autoOpen">): string {
  return (
    previewAsset(openThumbPath(row.cardLight, row.autoOpen, "light", true)) ||
    previewAsset(openThumbPath(row.thumbLight, row.autoOpen, "light", false))
  );
}

/** A preview that reads well as a picture: real image, light stage, sensible height. */
function showable(row: TileRow, minHeight = 0): boolean {
  const h = row.heightDesktop ?? MIN_STAGE;
  return (
    !GLYPH_LIBS.has(row.lib) &&
    Boolean(tileImage(row)) &&
    lightness(row.tone?.light) > 0.85 &&
    h >= Math.max(96, minHeight) &&
    h <= 900
  );
}

function toTile(row: TileRow, libs: ReadonlyMap<string, LibraryLite>): PreviewTile {
  return {
    id: row.id,
    library: row.creditLibrary ?? libs.get(row.lib)?.name ?? humanizeSlug(row.lib),
    title: displayTitle(row.title, row.item),
    href: componentPath(row.lib, row.item),
    cardLight: tileImage(row),
    toneLight: row.tone?.light ?? "#ffffff",
  };
}

/** Up to `n` showable previews from a set's entry list, richest content first among the first
 *  ten; falls back to any preview with an image when too few are showable. One per library. */
function pickTiles(
  ids: readonly string[],
  rows: ReadonlyMap<string, TileRow>,
  n: number,
  minHeight = 0,
): TileRow[] {
  const list = ids.flatMap((id) => {
    const row = rows.get(id);
    return row ? [row] : [];
  });
  const good = list.filter((r) => showable(r, minHeight));
  const head = good.slice(0, 10).sort((a, b) => (b.heightDesktop ?? 0) - (a.heightDesktop ?? 0));
  const ranked = [...head, ...good.slice(10), ...list.filter((r) => !good.includes(r))];
  const seen = new Set<string>();
  return ranked
    .filter((r) => Boolean(tileImage(r)) && !seen.has(r.lib) && Boolean(seen.add(r.lib)))
    .slice(0, n);
}

async function tileRowsByIds(db: Database, ids: readonly string[]): Promise<Map<string, TileRow>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const rows = (await db
    .select(TILE_COLUMNS)
    .from(previews)
    .where(inArray(previews.id, unique))) as TileRow[];
  return new Map(rows.map((r) => [r.id, r]));
}

async function libraryLites(db: Database): Promise<Map<string, LibraryLite>> {
  const rows = await db
    .select({
      slug: libraries.slug,
      name: libraries.name,
      logoUrl: libraries.logoUrl,
      featured: libraries.featured,
      rankingScore: libraries.rankingScore,
    })
    .from(libraries)
    .where(eq(libraries.archived, false));
  return new Map(rows.map((r) => [r.slug, r]));
}

function leadIndex(type: string): number {
  const i = LEAD_TYPES.indexOf(type);
  return i === -1 ? Number.POSITIVE_INFINITY : i;
}

function liveSrc(path: string): string {
  const url = previewAsset(path);
  if (!url) return "";
  try {
    const parsed = new URL(url);
    parsed.searchParams.set("mode", "light");
    return parsed.toString();
  } catch {
    return "";
  }
}

const EMPTY_CHROME: ChromeSummary = {
  libraryCount: 0,
  previewCount: 0,
  previewLibraryCount: 0,
  compareSetCount: 0,
  popularSets: [],
  topLibraries: [],
  updatedAt: null,
};

/** Everything the header, rail and footer show, in one connection (per-isolate TTL + dedupe). */
export function getChromeSummary(): Promise<ChromeSummary> {
  if (!isDbConfigured()) return Promise.resolve(EMPTY_CHROME);
  return chromeTtlCache.getOrLoad("chrome", () =>
    query("getChromeSummary", EMPTY_CHROME, async (db) => {
      const [[libCount], [previewTotals], sets, topLibs] = await Promise.all([
        db.select({ n: count() }).from(libraries).where(eq(libraries.archived, false)),
        db
          .select({
            n: count(),
            libraries: sql<number>`count(distinct ${previews.librarySlug})`,
            updatedAt: sql<Date | string | null>`max(${previews.updatedAt})`,
          })
          .from(previews),
        db
          .select({
            type: compareSets.type,
            label: compareSets.label,
            libraryCount: compareSets.libraryCount,
            updatedAt: compareSets.updatedAt,
          })
          .from(compareSets),
        // Featured libraries with the most live previews (any library when none are featured).
        db
          .select({ slug: libraries.slug, name: libraries.name, n: count(previews.id) })
          .from(libraries)
          .leftJoin(previews, eq(previews.librarySlug, libraries.slug))
          .where(eq(libraries.archived, false))
          .groupBy(libraries.slug, libraries.name, libraries.featured)
          .orderBy(desc(libraries.featured), desc(count(previews.id)), asc(libraries.name))
          .limit(6),
      ]);
      const ranked = [...sets].sort(
        (a, b) =>
          leadIndex(a.type) - leadIndex(b.type) ||
          b.libraryCount - a.libraryCount ||
          a.type.localeCompare(b.type),
      );
      const setUpdated = sets.reduce<number>((max, s) => Math.max(max, s.updatedAt.getTime()), 0);
      // postgres-js may hand back the aggregate as a Date or as text, depending on type parsing.
      const rawUpdated: unknown = previewTotals?.updatedAt;
      const previewUpdated =
        rawUpdated instanceof Date
          ? rawUpdated.getTime()
          : typeof rawUpdated === "string"
            ? Date.parse(rawUpdated)
            : 0;
      const latest = Math.max(setUpdated, Number.isNaN(previewUpdated) ? 0 : previewUpdated);
      return {
        libraryCount: Number(libCount?.n ?? 0),
        previewCount: Number(previewTotals?.n ?? 0),
        previewLibraryCount: Number(previewTotals?.libraries ?? 0),
        compareSetCount: sets.length,
        popularSets: ranked.slice(0, 6).map((s) => ({
          type: s.type,
          label: s.label || typeLabel(s.type),
        })),
        topLibraries: topLibs.map((l) => ({ slug: l.slug, name: l.name })),
        updatedAt: latest ? new Date(latest).toISOString() : null,
      };
    }),
  );
}

const EMPTY_TOUR: FeatureTourData = { viewer: null, credit: null, facts: [], shortlist: [] };

const EMPTY_LANDING: LandingData = {
  dbConfigured: false,
  stats: { libraries: 0, items: 0, previews: 0, previewLibraryCount: 0, compareSets: 0 },
  heroTiles: [],
  stage: null,
  wallLibraries: [],
  swipePairs: [],
  explorerGroups: [],
  featureTour: EMPTY_TOUR,
};

/** Hero wall: clean, recognisable types, interleaved so neighbouring tiles differ. */
const HERO_TYPES = [
  "date-picker",
  "switch",
  "select",
  "card",
  "tabs",
  "button",
  "toast",
  "input",
  "slider",
  "checkbox",
  "combobox",
  "calendar",
];
/** The landing board: these date pickers render full-size when live; others fill in. */
const STAGE_IDS = [
  "watermelon/date-picker-1",
  "chakra-ui/date-picker",
  "beui/date-range-picker",
  "uiarc/date-picker",
];
const SWIPE_TYPES = ["calendar", "accordion", "chart", "tabs", "card", "date-picker"];
const VIEWER_ID = "panelo/balance-chart";
/** How many of each set's entries are sampled for tiles. */
const SAMPLE_PER_SET = 16;

/** Everything the landing page renders, in one connection (per-isolate TTL + dedupe). */
export function getLandingData(): Promise<LandingData> {
  if (!isDbConfigured()) return Promise.resolve(EMPTY_LANDING);
  return landingCache.getOrLoad("landing", () =>
    query("getLandingData", EMPTY_LANDING, async (db) => {
      const [[libCount], [itemCount], [previewCount], sets, libs, counts] = await Promise.all([
        db.select({ n: count() }).from(libraries).where(eq(libraries.archived, false)),
        db.select({ n: count() }).from(items),
        db.select({ n: count() }).from(previews),
        db.select().from(compareSets),
        libraryLites(db),
        previewCounts(db),
      ]);
      const setByType = new Map(sets.map((s) => [s.type, s]));

      // The stage: date pickers when published, else the widest comparison.
      const stageSet =
        setByType.get("date-picker") ??
        [...sets].sort((a, b) => b.entryIds.length - a.entryIds.length)[0];
      const stageIds = stageSet
        ? [
            ...STAGE_IDS.filter((id) => stageSet.entryIds.includes(id)),
            ...stageSet.entryIds.filter((id) => !STAGE_IDS.includes(id)),
          ].slice(0, 12)
        : [];

      const sampleIds = [...sets.flatMap((s) => s.entryIds.slice(0, SAMPLE_PER_SET)), VIEWER_ID];
      const [tileRows, stagePool, chartFallback] = await Promise.all([
        tileRowsByIds(db, sampleIds),
        entriesByIds(db, stageIds),
        db
          .select({ preview: previews, library: libraries })
          .from(previews)
          .leftJoin(libraries, eq(previews.librarySlug, libraries.slug))
          .where(
            and(
              eq(previews.componentType, "chart"),
              isNotNull(previews.thumbLight),
              isNotNull(previews.thumbPhone),
            ),
          )
          // The chosen chart first; otherwise the fullest chart (a lone chart icon would leave the
          // tour's stage nearly empty), then featured and ranked libraries.
          .orderBy(
            sql`${previews.id} = ${VIEWER_ID} desc`,
            sql`coalesce(${previews.heightDesktop}, 0) >= 240 desc`,
            desc(libraries.featured),
            desc(libraries.rankingScore),
            asc(previews.id),
          )
          .limit(6),
      ]);

      const stageEntries = onePerLibrary(stagePool, 4);
      const stage =
        stageSet && stageEntries.length
          ? {
              type: stageSet.type,
              label: stageSet.label || typeLabel(stageSet.type),
              totalCount: stageSet.entryIds.length,
              entries: stageEntries,
            }
          : null;

      // Hero: three rounds over the hero types, never two from one library in a row.
      const heroPicks = HERO_TYPES.map((t) =>
        pickTiles(setByType.get(t)?.entryIds ?? [], tileRows, 3, 100),
      );
      const heroRows: TileRow[] = [];
      const heroSeen = new Set<string>();
      for (let round = 0; round < 3; round++) {
        for (const list of heroPicks) {
          const row = list[round];
          if (!row || heroSeen.has(row.id) || heroRows.at(-1)?.lib === row.lib) continue;
          heroSeen.add(row.id);
          heroRows.push(row);
        }
      }
      // Top up from every other set so the wall is never sparse.
      for (const s of sets) {
        if (heroRows.length >= 40) break;
        for (const row of pickTiles(s.entryIds, tileRows, 2, 100)) {
          if (heroRows.length >= 40) break;
          if (heroSeen.has(row.id) || heroRows.at(-1)?.lib === row.lib) continue;
          heroSeen.add(row.id);
          heroRows.push(row);
        }
      }
      const heroTiles: HeroTile[] = heroRows
        .slice(0, 40)
        .map((r) => ({ ...toTile(r, libs), lib: r.lib, item: r.item }));

      // Libraries with live previews; marks first, then featured, then most previews.
      const ranked: StripLibrary[] = [...libs.values()]
        .map((l) => ({
          slug: l.slug,
          name: l.name,
          logo: previewAsset(l.logoUrl) || null,
          previews: counts.get(l.slug) ?? 0,
          featured: l.featured,
        }))
        .filter((l) => l.previews > 0 || l.logo)
        .sort(
          (a, b) =>
            Number(Boolean(b.logo)) - Number(Boolean(a.logo)) ||
            Number(b.featured) - Number(a.featured) ||
            b.previews - a.previews ||
            a.name.localeCompare(b.name),
        );

      // Drag the line: two previews per type, at rest, similar in height, from different libraries.
      const side = (row: TileRow): SwipeSide | null => {
        const src = liveSrc(row.previewPath);
        if (!src) return null;
        const lib = libs.get(row.lib);
        return {
          id: row.id,
          library: row.creditLibrary ?? lib?.name ?? humanizeSlug(row.lib),
          logo: previewAsset(lib?.logoUrl) || null,
          src,
          height: row.heightDesktop ?? MIN_STAGE,
          tone: row.tone?.light ?? "#ffffff",
          href: componentPath(row.lib, row.item),
        };
      };
      const swipeTypes = [
        ...SWIPE_TYPES.filter((t) => setByType.has(t)),
        ...rankSets(sets.map(toSetSummary))
          .map((s) => s.type)
          .filter((t) => !SWIPE_TYPES.includes(t)),
      ];
      const swipePairs: SwipePair[] = [];
      for (const type of swipeTypes) {
        if (swipePairs.length >= 4) break;
        const set = setByType.get(type);
        if (!set) continue;
        const pool = set.entryIds.flatMap((id) => {
          const row = tileRows.get(id);
          const h = row?.heightDesktop ?? 0;
          return row && showable(row) && !row.autoOpen && h >= 220 && h <= 480 ? [row] : [];
        });
        let pair: SwipePair | null = null;
        for (let i = 0; i < pool.length && !pair; i++) {
          for (let j = i + 1; j < pool.length && !pair; j++) {
            const a = pool[i];
            const b = pool[j];
            if (!a || !b || a.lib === b.lib) continue;
            const ha = a.heightDesktop ?? MIN_STAGE;
            const hb = b.heightDesktop ?? MIN_STAGE;
            if (Math.max(ha, hb) / Math.min(ha, hb) > 1.25) continue;
            const sa = side(a);
            const sb = side(b);
            if (sa && sb) {
              pair = { type, label: set.label || typeLabel(type), left: sa, right: sb };
            }
          }
        }
        if (pair) swipePairs.push(pair);
      }

      // Explorer: up to three types per group, most-searched first, each with real previews.
      const explorerGroups: ExplorerGroup[] = TYPE_GROUPS.map((group) => ({
        id: group.id,
        label: group.label,
        items: group.types
          .flatMap((type): ExplorerType[] => {
            const set = setByType.get(type);
            if (!set) return [];
            const picks = pickTiles(set.entryIds, tileRows, 4, 160);
            if (!picks.length) return [];
            return [
              {
                type,
                label: set.label || typeLabel(type),
                count: set.entryIds.length,
                libraries: set.libraryCount,
                picks: picks.map((r) => toTile(r, libs)),
              },
            ];
          })
          .sort(
            (a, b) =>
              leadIndex(a.type) - leadIndex(b.type) ||
              b.picks.length - a.picks.length ||
              b.libraries - a.libraries,
          )
          .slice(0, 3),
      })).filter((g) => g.items.length > 0);

      // Feature tour: a real chart for light/dark/phone, the stage's first entry as the worked
      // credit example, measured facts from the stage pool, and stage entries to shortlist.
      const viewerRow = chartFallback.find((r) => r.preview.id === VIEWER_ID) ?? chartFallback[0];
      let viewer: FeatureTourData["viewer"] = null;
      if (viewerRow) {
        const e = toEntry(viewerRow.preview, viewerRow.library);
        if (e.thumbs.light) {
          viewer = {
            id: e.id,
            library: e.library,
            title: e.title,
            href: e.componentUrl,
            light: e.thumbs.light,
            dark: e.thumbs.dark,
            phone: e.thumbs.phone,
            toneLight: e.tone?.light ?? "#ffffff",
            toneDark: e.tone?.dark ?? "#000000",
            path: e.path,
            height: e.height,
          };
        }
      }
      const example = stageEntries[0] ?? stagePool[0];
      const credit: FeatureTourData["credit"] = example
        ? {
            id: example.id,
            library: example.library,
            title: example.title,
            author: example.author,
            licence: example.licence,
            install: example.install,
            sourceUrl: example.homepage,
            sourceFile: example.sourceFile,
            adapter: example.adapter,
          }
        : null;
      const facts: FeatureTourFact[] = [];
      for (const e of stagePool) {
        if (facts.length >= 4) break;
        if (!e.sizeKB || facts.some((f) => f.library === e.library)) continue;
        facts.push({
          library: e.library,
          built:
            e.facts.primitives.join(" + ") ||
            (e.adapter === "html" ? "No JavaScript" : "Plain React"),
          files: e.facts.filesAdded,
          packages: e.facts.packages.length,
          kb: e.sizeKB,
        });
      }
      const shortlist = stageEntries.slice(0, 4).map((e) => ({
        id: e.id,
        name: e.library,
        title: e.title,
        logo: e.logo ?? null,
      }));

      return {
        dbConfigured: true,
        stats: {
          libraries: Number(libCount?.n ?? 0),
          items: Number(itemCount?.n ?? 0),
          previews: Number(previewCount?.n ?? 0),
          previewLibraryCount: [...counts.values()].filter((n) => n > 0).length,
          compareSets: sets.length,
        },
        heroTiles,
        stage,
        wallLibraries: ranked.slice(0, 24),
        swipePairs,
        explorerGroups,
        featureTour: { viewer, credit, facts, shortlist },
      };
    }),
  );
}

/** Every compare set, ranked, with up to four card tiles for `TypeCard`. */
export function getCompareHubData(): Promise<CompareHubSet[]> {
  if (!isDbConfigured()) return Promise.resolve([]);
  return compareHubCache.getOrLoad("compare-hub", () =>
    query("getCompareHubData", [], async (db) => {
      const [sets, libs] = await Promise.all([db.select().from(compareSets), libraryLites(db)]);
      const rows = await tileRowsByIds(
        db,
        sets.flatMap((s) => s.entryIds.slice(0, 10)),
      );
      const byType = new Map(sets.map((s) => [s.type, s]));
      return rankSets(sets.map(toSetSummary)).map((summary) => ({
        ...summary,
        tiles: pickTiles(byType.get(summary.type)?.entryIds.slice(0, 10) ?? [], rows, 4).map(
          (r) => {
            const t = toTile(r, libs);
            return { id: t.id, library: t.library, cardLight: t.cardLight, toneLight: t.toneLight };
          },
        ),
      }));
    }),
  );
}

/** One row in the /compare and /components sidebar. */
export interface CatalogNavType {
  type: string;
  label: string;
  previewCount: number;
  /** Libraries on the compare page, or 0 when the type has no compare page. */
  compareCount: number;
}

/** Every type with previews or a compare page, with counts only (no tiles): the sidebar's data.
 *  Two narrow aggregate queries, cached per isolate with in-flight deduplication. */
export function getCatalogNav(): Promise<CatalogNavType[]> {
  if (!isDbConfigured()) return Promise.resolve([]);
  return navTtlCache.getOrLoad("nav", () =>
    query("getCatalogNav", [] as CatalogNavType[], async (db) => {
      const [typeRows, setRows] = await Promise.all([
        db
          .select({ type: previews.componentType, n: count() })
          .from(previews)
          .where(ne(previews.componentType, "other"))
          .groupBy(previews.componentType),
        db
          .select({
            type: compareSets.type,
            label: compareSets.label,
            libraryCount: compareSets.libraryCount,
          })
          .from(compareSets),
      ]);
      const byType = new Map<string, CatalogNavType>();
      for (const r of typeRows) {
        byType.set(r.type, {
          type: r.type,
          label: typeLabel(r.type),
          previewCount: Number(r.n),
          compareCount: 0,
        });
      }
      for (const s of setRows) {
        const row = byType.get(s.type);
        if (row) row.compareCount = s.libraryCount;
        else
          byType.set(s.type, {
            type: s.type,
            label: s.label || typeLabel(s.type),
            previewCount: 0,
            compareCount: s.libraryCount,
          });
      }
      return [...byType.values()];
    }),
  );
}

/** Directory filter counts (source, licence, live previews) for the sidebar, cached like the nav. */
export function getLibraryFacets(): Promise<LibraryFacets> {
  if (!isDbConfigured()) return Promise.resolve(EMPTY_FACETS);
  return facetsTtlCache.getOrLoad("facets", () =>
    query("getLibraryFacets", EMPTY_FACETS, async (db) => {
      const [bySource, byLicence, [previewed]] = await Promise.all([
        db
          .select({ key: libraries.adapter, n: count() })
          .from(libraries)
          .groupBy(libraries.adapter),
        db
          .select({ key: libraries.licenceClass, n: count() })
          .from(libraries)
          .groupBy(libraries.licenceClass),
        db.select({ n: sql<number>`count(distinct ${previews.librarySlug})` }).from(previews),
      ]);
      const sources = Object.fromEntries(bySource.map((r) => [r.key, Number(r.n)]));
      return {
        total: Object.values(sources).reduce((a, b) => a + b, 0),
        withPreviews: Number(previewed?.n ?? 0),
        sources,
        licences: Object.fromEntries(byLicence.map((r) => [r.key, Number(r.n)])),
      };
    }),
  );
}

/** Every classified component type with counts and up to four sample tiles (one per library). */
export function listComponentTypes(): Promise<ComponentTypeSummary[]> {
  if (!isDbConfigured()) return Promise.resolve([]);
  return componentTypesCache.getOrLoad("component-types", () =>
    query("listComponentTypes", [], async (db) => {
      const [typeRows, itemRows, setRows, libs, samples] = await Promise.all([
        db
          .select({
            type: previews.componentType,
            n: count(),
            libs: sql<number>`count(distinct ${previews.librarySlug})`,
          })
          .from(previews)
          .where(ne(previews.componentType, "other"))
          .groupBy(previews.componentType),
        db
          .select({ type: items.componentType, n: count() })
          .from(items)
          .where(and(isNotNull(items.componentType), ne(items.componentType, "other")))
          .groupBy(items.componentType),
        db.select({ type: compareSets.type }).from(compareSets),
        libraryLites(db),
        // One preview per (type, library): the sample pool, a few thousand narrow rows at most.
        db
          .selectDistinctOn([previews.componentType, previews.librarySlug], TILE_COLUMNS)
          .from(previews)
          .where(
            and(
              ne(previews.componentType, "other"),
              or(isNotNull(previews.cardLight), isNotNull(previews.thumbLight)),
            ),
          )
          .orderBy(
            previews.componentType,
            previews.librarySlug,
            desc(previews.heightDesktop),
            asc(previews.id),
          ) as Promise<TileRow[]>,
      ]);
      const itemCounts = new Map(itemRows.map((r) => [r.type ?? "", Number(r.n)]));
      const compareTypes = new Set(setRows.map((r) => r.type));
      const libRank = (slug: string) => {
        const l = libs.get(slug);
        return (l?.featured ? 1000 : 0) + (l?.rankingScore ?? 0);
      };
      const pool = new Map<string, TileRow[]>();
      for (const row of samples) {
        const list = pool.get(row.componentType);
        if (list) list.push(row);
        else pool.set(row.componentType, [row]);
      }
      return typeRows
        .map((r) => {
          const rows = (pool.get(r.type) ?? []).sort(
            (a, b) =>
              Number(showable(b)) - Number(showable(a)) ||
              libRank(b.lib) - libRank(a.lib) ||
              a.id.localeCompare(b.id),
          );
          return {
            type: r.type,
            label: typeLabel(r.type),
            libraryCount: Number(r.libs),
            itemCount: itemCounts.get(r.type) ?? Number(r.n),
            previewCount: Number(r.n),
            hasCompare: compareTypes.has(r.type),
            tiles: rows.slice(0, 4).map((row) => toTile(row, libs)),
          };
        })
        .sort(
          (a, b) =>
            leadIndex(a.type) - leadIndex(b.type) ||
            b.libraryCount - a.libraryCount ||
            a.label.localeCompare(b.label),
        );
    }),
  );
}

const TYPE_PAGE_LIMIT = 240;

/** One component type: every preview (ranked), sources, primitives and counts.
 *  Propagates database errors rather than swallowing them as `null`, so a DB outage surfaces
 *  as a 500 error boundary instead of turning valid component pages into 404s. */
export async function getComponentTypePageData(
  type: string,
): Promise<ComponentTypePageData | null> {
  if (!type || type === "other" || !isDbConfigured()) return null;
  return componentTypePageCache.getOrLoad(type, async () => {
    const result = await withDb(async (db) => {
      const [rawEntries, [totals], [itemTotal], [set]] = await Promise.all([
        entriesOfType(db, type, TYPE_PAGE_LIMIT),
        db
          .select({ n: count(), libs: sql<number>`count(distinct ${previews.librarySlug})` })
          .from(previews)
          .where(eq(previews.componentType, type)),
        db.select({ n: count() }).from(items).where(eq(items.componentType, type)),
        db
          .select({ entryIds: compareSets.entryIds })
          .from(compareSets)
          .where(eq(compareSets.type, type))
          .limit(1),
      ]);
      const entries = rawEntries.filter(
        (e) => !isCompareExcluded({ name: e.item, title: e.title }, type, e.lib),
      );
      if (!entries.length) return null;
      const adapterCounts = new Map<Adapter, number>();
      const primitiveCounts = new Map<string, number>();
      for (const e of entries) {
        adapterCounts.set(e.adapter, (adapterCounts.get(e.adapter) ?? 0) + 1);
        for (const p of e.facts.primitives)
          primitiveCounts.set(p, (primitiveCounts.get(p) ?? 0) + 1);
      }
      const previewTotal = Number(totals?.n ?? entries.length);
      return {
        type,
        label: typeLabel(type),
        libraryCount: Number(totals?.libs ?? new Set(entries.map((e) => e.lib)).size),
        itemCount: Number(itemTotal?.n ?? 0) || previewTotal,
        previewCount: previewTotal,
        compareCount: set?.entryIds.length ?? 0,
        // Featured libraries first, then registry ranking (the compare pages' ordering rule).
        entries,
        adapters: [...adapterCounts.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([adapter, n]) => ({
            adapter,
            label: ADAPTER_LABELS[adapter] ?? adapter,
            count: n,
          })),
        primitives: [...primitiveCounts.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([name, n]) => ({ name, count: n })),
      };
    });
    return result ?? null;
  });
}
