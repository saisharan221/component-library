// Sites reads (`app.sites`, `app.site_screens`, `app.site_parts`). Kept apart from the catalog:
// every function catches its own failure, so a database without the sites tables yet (before
// packages/db/sql/002_sites.sql is applied) only empties /sites and never breaks another page.
import { type CompareEntry, typeLabel } from "@cc/core";
import {
  type BuiltWithClaim,
  type BuiltWithTag,
  liveMatches,
  type PartBox,
  siteCategoryLabel,
} from "@cc/core/sites";
import {
  and,
  asc,
  type Database,
  eq,
  ilike,
  inArray,
  libraries,
  or,
  previews,
  siteParts,
  siteScreens,
  sites,
} from "@cc/db";
import { previewAsset, toEntry } from "./catalog.server.ts";
import { withDb } from "./db.server.ts";
import { sitePath } from "./sites.ts";

// ---------------------------------------------------------------------------------------------
// Shapes (JSON-serialisable)

export interface SiteSummary {
  slug: string;
  name: string;
  url: string;
  category: string;
  categoryLabel: string;
  summary: string;
  ossAlternativeTo: string | null;
  /** First screen, for the card. */
  thumb: string;
  thumbWidth: number;
  thumbHeight: number;
  screenCount: number;
  partCount: number;
  /** Component types of its approved parts, most frequent first. */
  types: string[];
  /** Approved part boxes on the card's screen, drawn over the thumbnail. */
  boxes: PartBox[];
}

export interface ScreenView {
  slug: string;
  title: string;
  imageLight: string;
  imageDark: string | null;
  imagePhone: string | null;
  thumb: string;
  width: number;
  height: number;
  phoneWidth: number | null;
  phoneHeight: number | null;
  capturedAt: string;
  sourceUrl: string;
}

export interface PartView {
  /** `<screen>/<part>`: the `?part=` deep link. */
  key: string;
  screen: string;
  slug: string;
  label: string;
  type: string;
  typeLabel: string;
  box: PartBox;
  boxPhone: PartBox | null;
  builtWith: BuiltWithClaim | null;
  notes: string | null;
  /** Up to three closest live previews of the same type, best first. */
  matches: CompareEntry[];
}

export interface SitePage {
  site: Omit<
    SiteSummary,
    "thumb" | "thumbWidth" | "thumbHeight" | "screenCount" | "partCount" | "boxes"
  > & {
    builtWith: BuiltWithClaim[];
    captureMethod: string;
  };
  screens: ScreenView[];
  parts: PartView[];
  /** Other sites for the "More teardowns" row. */
  more: SiteSummary[];
}

export interface SeenInPart {
  site: string;
  siteName: string;
  key: string;
  label: string;
  thumb: string;
  /** Full-resolution light capture, for parts too small to crop from the thumb. */
  image: string;
  width: number;
  height: number;
  box: PartBox;
  url: string;
}

async function safe<T>(label: string, fallback: T, fn: (db: Database) => Promise<T>): Promise<T> {
  try {
    return (await withDb(fn)) ?? fallback;
  } catch (error) {
    console.error(`[sites] ${label} failed`, error);
    return fallback;
  }
}

function claimOf(p: typeof siteParts.$inferSelect): BuiltWithClaim | null {
  if (!p.builtWith || !p.builtWithName) return null;
  return {
    name: p.builtWithName,
    tag: p.builtWith as BuiltWithTag,
    url: p.builtWithUrl,
    note: p.builtWithNote,
  };
}

function rankTypes(types: readonly string[]): string[] {
  const counts = new Map<string, number>();
  for (const t of types) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
}

async function summaries(db: Database, only?: string[]): Promise<SiteSummary[]> {
  const where = only?.length
    ? and(eq(sites.archived, false), inArray(sites.slug, only))
    : eq(sites.archived, false);
  const [siteRows, screenRows, partRows] = await Promise.all([
    db.select().from(sites).where(where).orderBy(asc(sites.position), asc(sites.name)),
    db
      .select({
        id: siteScreens.id,
        site: siteScreens.siteSlug,
        thumb: siteScreens.thumb,
        width: siteScreens.width,
        height: siteScreens.height,
        position: siteScreens.position,
      })
      .from(siteScreens)
      .orderBy(asc(siteScreens.position)),
    db
      .select({
        site: siteParts.siteSlug,
        screen: siteParts.screenId,
        type: siteParts.componentType,
        box: siteParts.box,
      })
      .from(siteParts)
      .where(eq(siteParts.status, "approved")),
  ]);
  return siteRows.flatMap((s) => {
    const screens = screenRows.filter((r) => r.site === s.slug);
    const first = screens[0];
    if (!first) return [];
    const own = partRows.filter((p) => p.site === s.slug);
    const types = own.map((p) => p.type);
    return [
      {
        slug: s.slug,
        name: s.name,
        url: s.url,
        category: s.category,
        categoryLabel: siteCategoryLabel(s.category),
        summary: s.summary,
        ossAlternativeTo: s.ossAlternativeTo,
        thumb: previewAsset(first.thumb),
        thumbWidth: first.width,
        thumbHeight: first.height,
        screenCount: screens.length,
        partCount: types.length,
        types: rankTypes(types),
        boxes: own.filter((p) => p.screen === first.id).map((p) => p.box),
      },
    ];
  });
}

export function listSites(): Promise<SiteSummary[]> {
  return safe("listSites", [], (db) => summaries(db));
}

/** Previews by id as compare entries, in the ids' order (gone ones dropped). */
async function entries(db: Database, ids: readonly string[]): Promise<Map<string, CompareEntry>> {
  if (!ids.length) return new Map();
  const rows = await db
    .select({ preview: previews, library: libraries })
    .from(previews)
    .leftJoin(libraries, eq(previews.librarySlug, libraries.slug))
    .where(and(inArray(previews.id, [...ids])));
  return new Map(
    rows
      .filter((r) => !r.library?.archived)
      .map((r) => [r.preview.id, toEntry(r.preview, r.library)]),
  );
}

export function getSitePage(slug: string): Promise<SitePage | null> {
  return safe("getSitePage", null, async (db) => {
    const [site] = await db
      .select()
      .from(sites)
      .where(and(eq(sites.slug, slug), eq(sites.archived, false)))
      .limit(1);
    if (!site) return null;
    const [screenRows, partRows] = await Promise.all([
      db
        .select()
        .from(siteScreens)
        .where(eq(siteScreens.siteSlug, slug))
        .orderBy(asc(siteScreens.position)),
      db
        .select({ part: siteParts, screen: siteScreens.slug, screenPos: siteScreens.position })
        .from(siteParts)
        .innerJoin(siteScreens, eq(siteParts.screenId, siteScreens.id))
        .where(and(eq(siteParts.siteSlug, slug), eq(siteParts.status, "approved")))
        .orderBy(asc(siteScreens.position), asc(siteParts.position)),
    ]);
    if (!screenRows.length) return null;
    const byId = await entries(db, [
      ...new Set(partRows.flatMap((r) => (r.part.matches ?? []).map((m) => m.id))),
    ]);
    const parts: PartView[] = partRows.map(({ part, screen }) => ({
      key: `${screen}/${part.slug}`,
      screen,
      slug: part.slug,
      label: part.label,
      type: part.componentType,
      typeLabel: typeLabel(part.componentType),
      box: part.box,
      boxPhone: part.boxPhone ?? null,
      builtWith: claimOf(part),
      notes: part.notes,
      matches: liveMatches(part.matches ?? [], (id) => byId.has(id)).flatMap((m) => {
        const e = byId.get(m.id);
        return e ? [e] : [];
      }),
    }));
    const others = await summaries(db);
    const types = parts.map((p) => p.type);
    return {
      site: {
        slug: site.slug,
        name: site.name,
        url: site.url,
        category: site.category,
        categoryLabel: siteCategoryLabel(site.category),
        summary: site.summary,
        ossAlternativeTo: site.ossAlternativeTo,
        builtWith: site.builtWith ?? [],
        captureMethod: site.captureMethod,
        types: rankTypes(types),
      },
      screens: screenRows.map((s) => ({
        slug: s.slug,
        title: s.title,
        imageLight: previewAsset(s.imageLight),
        imageDark: previewAsset(s.imageDark) || null,
        imagePhone: previewAsset(s.imagePhone) || null,
        thumb: previewAsset(s.thumb),
        width: s.width,
        height: s.height,
        phoneWidth: s.phoneWidth,
        phoneHeight: s.phoneHeight,
        capturedAt: s.capturedAt.toISOString(),
        sourceUrl: s.sourceUrl,
      })),
      parts,
      more: others.filter((o) => o.slug !== slug).slice(0, 6),
    };
  });
}

/** Approved parts of one component type, for the "Seen in" strip on /compare/$type. */
export function getSeenIn(type: string, limit = 8): Promise<SeenInPart[]> {
  return safe("getSeenIn", [], async (db) => {
    const rows = await db
      .select({ part: siteParts, screen: siteScreens, site: sites })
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
    return rows.map(({ part, screen, site }) => {
      const key = `${screen.slug}/${part.slug}`;
      return {
        site: site.slug,
        siteName: site.name,
        key,
        label: part.label,
        thumb: previewAsset(screen.thumb),
        image: previewAsset(screen.imageLight),
        width: screen.width,
        height: screen.height,
        box: part.box,
        url: sitePath(site.slug, key),
      };
    });
  });
}

export interface SiteSearchHit {
  id: string;
  title: string;
  sub: string;
  url: string;
}

/** Sites and their parts matching a term (⌘K, /search, /api/search). */
export function searchSites(term: string, limit = 6): Promise<SiteSearchHit[]> {
  const q = term.trim().slice(0, 64);
  if (!q) return Promise.resolve([]);
  const literal = (t: string) => t.replace(/[\\%_]/g, (c) => `\\${c}`);
  const pattern = `%${literal(q)}%`;
  // "date picker" should find parts of type `date-picker`.
  const typePattern = `%${literal(q.toLowerCase().replace(/\s+/g, "-"))}%`;
  return safe("searchSites", [], async (db) => {
    const [siteRows, partRows] = await Promise.all([
      db
        .select()
        .from(sites)
        .where(
          and(
            eq(sites.archived, false),
            or(
              ilike(sites.name, pattern),
              ilike(sites.slug, pattern),
              ilike(sites.category, pattern),
              ilike(sites.ossAlternativeTo, pattern),
            ),
          ),
        )
        .orderBy(asc(sites.position))
        .limit(limit),
      db
        .select({ part: siteParts, screen: siteScreens.slug, siteName: sites.name })
        .from(siteParts)
        .innerJoin(siteScreens, eq(siteParts.screenId, siteScreens.id))
        .innerJoin(sites, eq(siteParts.siteSlug, sites.slug))
        .where(
          and(
            eq(siteParts.status, "approved"),
            eq(sites.archived, false),
            or(
              ilike(siteParts.label, pattern),
              ilike(siteParts.componentType, typePattern),
              ilike(sites.name, pattern),
            ),
          ),
        )
        .orderBy(asc(sites.position), asc(siteParts.position))
        .limit(limit),
    ]);
    return [
      ...siteRows.map((s) => ({
        id: `site:${s.slug}`,
        title: s.name,
        sub: s.ossAlternativeTo
          ? `UI teardown, open-source alternative to ${s.ossAlternativeTo}`
          : `UI teardown, ${siteCategoryLabel(s.category).toLowerCase()}`,
        url: sitePath(s.slug),
      })),
      ...partRows.map(({ part, screen, siteName }) => ({
        id: `site:${part.id}`,
        title: `${siteName}: ${part.label}`,
        sub: `${typeLabel(part.componentType)} in a real product`,
        url: sitePath(part.siteSlug, `${screen}/${part.slug}`),
      })),
    ].slice(0, limit);
  });
}

export function getSitesSitemapEntries(): Promise<{ path: string; lastmod: string | null }[]> {
  return safe("getSitesSitemapEntries", [], async (db) => {
    const rows = await db
      .select({ slug: sites.slug, updatedAt: sites.updatedAt })
      .from(sites)
      .where(eq(sites.archived, false));
    return rows.map((r) => ({ path: sitePath(r.slug), lastmod: r.updatedAt.toISOString() }));
  });
}
