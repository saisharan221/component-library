// Catalog reads from Supabase Postgres (`app` schema) via `withDb()`. Every function degrades
// gracefully: with no DATABASE_URL / HYPERDRIVE binding (local dev, CI, previews) it returns empty
// data instead of throwing, and a failing query is logged and treated the same way.
import { buildPreviewUrl } from "@cc/config";
import {
  ADAPTER_LABELS,
  type CompareEntry,
  displayTitle,
  humanizeSlug,
  LEAD_TYPES,
  licenceLabel,
  MIN_STAGE,
  type PreviewFacts,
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
  items,
  type Library,
  libraries,
  ne,
  or,
  type Preview,
  previews,
} from "@cc/db";
import { withDb } from "./db.server.ts";
import { MAX_SHORTLIST } from "./limits.ts";
import { encodePathSegment, encodeSplatPath } from "./seo.ts";
import { site } from "./site.ts";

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

export type SearchKind = "compare" | "library" | "component";

export interface SearchHit {
  id: string;
  kind: SearchKind;
  title: string;
  sub: string;
  url: string;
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

/** A `previews` row (plus its library, when joined) → the serialisable compare tile shape. */
export function toEntry(p: Preview, lib: Library | null): CompareEntry {
  const credit = p.credit;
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
      light: previewAsset(p.thumbLight),
      dark: previewAsset(p.thumbDark ?? p.thumbLight),
      phone: previewAsset(p.thumbPhone ?? p.thumbLight),
    },
    height: {
      desktop: p.heightDesktop ?? MIN_STAGE,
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
  return query("getOverviewStats", EMPTY_OVERVIEW, async (db) => {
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
  });
}

export function listCompareSets(): Promise<CompareSetSummary[]> {
  return query("listCompareSets", [], async (db) => {
    const sets = await db.select().from(compareSets);
    return rankSets(sets.map(toSetSummary));
  });
}

export function getComparePageData(type: string): Promise<ComparePageData | null> {
  return query("getComparePageData", null, async (db) => {
    const [set] = await db.select().from(compareSets).where(eq(compareSets.type, type)).limit(1);
    const entries = set ? await entriesByIds(db, set.entryIds) : await entriesOfType(db, type, 48);
    if (!set && !entries.length) return null;
    const siblings = (await db.select().from(compareSets))
      .filter((s) => s.type !== type)
      .map(toSetSummary);
    return {
      type,
      label: set?.label || typeLabel(type),
      libraryCount: set?.libraryCount || new Set(entries.map((e) => e.lib)).size,
      entries,
      siblings: rankSets(siblings),
    };
  });
}

export function listLibraries(filters: LibraryFilters = {}): Promise<LibrarySummary[]> {
  return query("listLibraries", [], async (db) => {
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
      conditions.push(eq(libraries.licenceClass, filters.licenceClass as Library["licenceClass"]));
    }
    const rows = await db
      .select()
      .from(libraries)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(libraries.featured), desc(libraries.rankingScore), asc(libraries.name))
      .limit(Math.min(Math.max(filters.limit ?? 500, 1), 1000));
    const counts = await previewCounts(db);
    return rows.map((l) => toLibrarySummary(l, counts.get(l.slug) ?? 0));
  });
}

export function getLibraryDetail(slug: string): Promise<LibraryDetail | null> {
  return query("getLibraryDetail", null, async (db) => {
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
  });
}

export function getComponentDetail(lib: string, item: string): Promise<ComponentDetail | null> {
  return query("getComponentDetail", null, async (db) => {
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
  });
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

export function searchCatalog(raw: string): Promise<SearchHit[]> {
  const term = raw.trim().slice(0, 64);
  if (!term) return Promise.resolve([]);
  const pattern = likePattern(term);
  return query("searchCatalog", [], async (db) => {
    const [setRows, libRows, previewRows] = await Promise.all([
      db
        .select()
        .from(compareSets)
        .where(or(ilike(compareSets.label, pattern), ilike(compareSets.type, pattern)))
        .orderBy(desc(compareSets.libraryCount))
        .limit(4),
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
        .orderBy(desc(libraries.featured), desc(libraries.rankingScore))
        .limit(6),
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
        .orderBy(desc(libraries.featured), desc(libraries.rankingScore))
        .limit(SEARCH_LIMIT),
    ]);
    const hits: SearchHit[] = [
      ...setRows.map((s) => ({
        id: `compare:${s.type}`,
        kind: "compare" as const,
        title: s.label || typeLabel(s.type),
        sub: `${s.libraryCount} libraries side by side`,
        url: `/compare/${encodePathSegment(s.type)}`,
      })),
      ...libRows.map((l) => ({
        id: `library:${l.slug}`,
        kind: "library" as const,
        title: l.name,
        sub: [ADAPTER_LABELS[l.adapter], libraryLicence(l)].filter(Boolean).join(" · "),
        url: `/libraries/${encodePathSegment(l.slug)}`,
      })),
      ...previewRows.map(({ preview: p, libraryName }) => ({
        id: `component:${p.id}`,
        kind: "component" as const,
        title: displayTitle(p.title, p.itemName),
        sub: `${libraryName ?? humanizeSlug(p.librarySlug)} · ${typeLabel(p.componentType)}`,
        url: componentPath(p.librarySlug, p.itemName),
      })),
    ];
    return hits.slice(0, SEARCH_LIMIT);
  });
}

export function getSitemapEntries(): Promise<SitemapEntry[]> {
  return query("getSitemapEntries", [], async (db) => {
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
          updatedAt: previews.updatedAt,
        })
        .from(previews)
        .limit(20_000),
    ]);
    return [
      ...setRows.map((s) => ({
        path: `/compare/${encodePathSegment(s.type)}`,
        lastmod: s.updatedAt.toISOString(),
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
  });
}
