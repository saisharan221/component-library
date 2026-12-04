// Sites reads (`app.sites`, `app.site_screens`, `app.site_parts`). Kept apart from the catalog:
// every function catches its own failure, so a database without the sites tables yet (before
// `bun run db:migrate` has run) only empties /sites and never breaks another page.
import { type CompareEntry, typeLabel } from "@cc/core";
import {
  type BuiltWithClaim,
  type BuiltWithTag,
  liveMatches,
  type PartBox,
  type PartCrop,
  type PartMatch,
  type ScreenPattern,
  type ScreenSpecs,
  type SiteLogo,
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
import { openThumbPath, previewAsset, toEntry } from "./catalog.server.ts";
import { isDbConfigured, withDb } from "./db.server.ts";
import { sitePath } from "./sites.ts";
import { TtlCache } from "./ttl-cache.ts";

const SITES_TTL_MS = 10 * 60_000;
const SITES_SITEMAP_TTL_MS = 15 * 60_000;

const sitesGalleryCache = new TtlCache<SitesGallery>({
  ttlMs: SITES_TTL_MS,
  maxEntries: 2,
  shouldCache: (v) => v.sites.length > 0 || v.parts.length > 0,
});
const sitePageCache = new TtlCache<SitePage | null>({
  ttlMs: SITES_TTL_MS,
  maxEntries: 32,
  shouldCache: (v) => v !== null,
});
const seenInCache = new TtlCache<SeenInPart[]>({
  ttlMs: SITES_TTL_MS,
  maxEntries: 64,
});
const sitesSitemapCache = new TtlCache<{ path: string; lastmod: string | null }[]>({
  ttlMs: SITES_SITEMAP_TTL_MS,
  maxEntries: 2,
  shouldCache: (v) => v.length > 0,
});

// ---------------------------------------------------------------------------------------------
// Shapes (JSON-serialisable)

/** A part cut out of its screenshot (absolute URLs on the preview origin). */
export interface CropView {
  light: string;
  dark: string | null;
  width: number;
  height: number;
  tone: { light: string; dark: string | null };
}

/** A product's icon (absolute URL) and whether it needs a tile on one theme. */
export interface LogoView {
  url: string;
  tone: "dark" | "light" | null;
}

/** A live preview plus its 16:10 card images (framed for cards, unlike the stage thumbnails). */
export type MatchEntry = CompareEntry & { card: { light: string; dark: string } };

/** One real part paired with its closest live component: the unit of the gallery. */
export interface GalleryPart {
  site: string;
  siteName: string;
  siteLogo: LogoView | null;
  /** `<screen>/<part>` */
  key: string;
  label: string;
  type: string;
  typeLabel: string;
  crop: CropView;
  match: MatchEntry | null;
}

export interface SiteSummary {
  slug: string;
  name: string;
  url: string;
  category: string;
  categoryLabel: string;
  summary: string;
  ossAlternativeTo: string | null;
  partCount: number;
  logo: LogoView | null;
  /** The part that represents the site (curated `hero`, else its first approved part). */
  hero: GalleryPart | null;
  /** Screen patterns of its approved reference screens (gallery filter). */
  patterns: string[];
}

export interface SitesGallery {
  sites: SiteSummary[];
  /** Every approved part with a crop, for browsing by component type. */
  parts: GalleryPart[];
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
  patterns: string[];
  mode: string | null;
  density: string | null;
  /** Reviewed "why it works" notes; empty unless the screen is an approved reference. */
  why: string[];
  /** Measured specs, shown with the notes (approved references only). */
  specs: ScreenSpecs | null;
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
  crop: CropView | null;
  builtWith: BuiltWithClaim | null;
  notes: string | null;
  /** Up to three closest live previews of the same type, best first. */
  matches: MatchEntry[];
}

export interface SitePage {
  site: {
    slug: string;
    name: string;
    url: string;
    category: string;
    categoryLabel: string;
    summary: string;
    ossAlternativeTo: string | null;
    builtWith: BuiltWithClaim[];
    captureMethod: string;
    hero: string | null;
    logo: LogoView | null;
  };
  screens: ScreenView[];
  parts: PartView[];
  /** Other sites for the "More sites" row. */
  more: SiteSummary[];
}

export interface SeenInPart extends GalleryPart {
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

function logoOf(logo: SiteLogo | null | undefined): LogoView | null {
  const url = logo ? previewAsset(logo.key) : "";
  return logo && url ? { url, tone: logo.tone } : null;
}

function cropOf(crop: PartCrop | null | undefined): CropView | null {
  if (!crop) return null;
  const light = previewAsset(crop.light);
  if (!light) return null;
  return {
    light,
    dark: previewAsset(crop.dark) || null,
    width: crop.width,
    height: crop.height,
    tone: crop.tone,
  };
}

/** Previews by id as compare entries with card images (gone or archived ones dropped). */
async function entries(db: Database, ids: readonly string[]): Promise<Map<string, MatchEntry>> {
  if (!ids.length) return new Map();
  const rows = await db
    .select({ preview: previews, library: libraries })
    .from(previews)
    .leftJoin(libraries, eq(previews.librarySlug, libraries.slug))
    .where(inArray(previews.id, [...ids]));
  return new Map(
    rows
      .filter((r) => !r.library?.archived)
      .map((r): [string, MatchEntry] => {
        const e = toEntry(r.preview, r.library);
        const p = r.preview;
        const light = previewAsset(openThumbPath(p.cardLight, p.autoOpen, "light", true));
        const dark = previewAsset(openThumbPath(p.cardDark, p.autoOpen, "dark", true));
        return [
          p.id,
          {
            ...e,
            card: { light: light || e.thumbs.light, dark: dark || light || e.thumbs.dark },
          },
        ];
      }),
  );
}

function bestMatch(
  matches: readonly PartMatch[] | null,
  byId: ReadonlyMap<string, MatchEntry>,
): MatchEntry | null {
  const [top] = liveMatches(matches ?? [], (id) => byId.has(id), 1);
  return top ? (byId.get(top.id) ?? null) : null;
}

/** Approved parts (with crops) of live sites, optionally of one type, each with its best match. */
async function galleryParts(db: Database, type?: string, limit = 200): Promise<GalleryPart[]> {
  const rows = await db
    .select({
      part: siteParts,
      screen: siteScreens.slug,
      siteName: sites.name,
      siteLogo: sites.logo,
    })
    .from(siteParts)
    .innerJoin(siteScreens, eq(siteParts.screenId, siteScreens.id))
    .innerJoin(sites, eq(siteParts.siteSlug, sites.slug))
    .where(
      and(
        eq(siteParts.status, "approved"),
        eq(sites.archived, false),
        type ? eq(siteParts.componentType, type) : undefined,
      ),
    )
    .orderBy(asc(sites.position), asc(siteScreens.position), asc(siteParts.position))
    .limit(limit);
  const byId = await entries(db, [
    ...new Set(rows.flatMap((r) => (r.part.matches ?? []).map((m) => m.id))),
  ]);
  return rows.flatMap(({ part, screen, siteName, siteLogo }) => {
    const crop = cropOf(part.crop);
    if (!crop) return [];
    return [
      {
        site: part.siteSlug,
        siteName,
        siteLogo: logoOf(siteLogo),
        key: `${screen}/${part.slug}`,
        label: part.label,
        type: part.componentType,
        typeLabel: typeLabel(part.componentType),
        crop,
        match: bestMatch(part.matches, byId),
      },
    ];
  });
}

async function gallery(db: Database): Promise<SitesGallery> {
  const [siteRows, parts, refs] = await Promise.all([
    db
      .select()
      .from(sites)
      .where(eq(sites.archived, false))
      .orderBy(asc(sites.position), asc(sites.name)),
    galleryParts(db),
    db
      .select({ site: siteScreens.siteSlug, patterns: siteScreens.patterns })
      .from(siteScreens)
      .where(eq(siteScreens.referenceStatus, "approved")),
  ]);
  const patternsOf = (slug: string) => [
    ...new Set(refs.filter((r) => r.site === slug).flatMap((r) => r.patterns ?? [])),
  ];
  const summaries = siteRows.flatMap((s): SiteSummary[] => {
    const own = parts.filter((p) => p.site === s.slug);
    if (!own.length) return [];
    const hero = own.find((p) => `${s.slug}/${p.key}` === s.hero) ?? own[0] ?? null;
    return [
      {
        slug: s.slug,
        name: s.name,
        url: s.url,
        category: s.category,
        categoryLabel: siteCategoryLabel(s.category),
        summary: s.summary,
        ossAlternativeTo: s.ossAlternativeTo,
        partCount: own.length,
        logo: logoOf(s.logo),
        hero,
        patterns: patternsOf(s.slug),
      },
    ];
  });
  return { sites: summaries, parts };
}

export function listSites(): Promise<SitesGallery> {
  if (!isDbConfigured()) return Promise.resolve({ sites: [], parts: [] });
  return sitesGalleryCache.getOrLoad("gallery", () =>
    safe("listSites", { sites: [], parts: [] }, (db) => gallery(db)),
  );
}

export function getSitePage(slug: string): Promise<SitePage | null> {
  if (!isDbConfigured()) return Promise.resolve(null);
  return sitePageCache.getOrLoad(slug, () =>
    safe("getSitePage", null, async (db) => {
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
        crop: cropOf(part.crop),
        builtWith: claimOf(part),
        notes: part.notes,
        matches: liveMatches(part.matches ?? [], (id) => byId.has(id)).flatMap((m) => {
          const e = byId.get(m.id);
          return e ? [e] : [];
        }),
      }));
      const others = (await gallery(db)).sites;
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
          hero: site.hero,
          logo: logoOf(site.logo),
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
          patterns: s.patterns ?? [],
          mode: s.mode ?? null,
          density: s.density ?? null,
          why: s.referenceStatus === "approved" ? (s.why ?? []) : [],
          specs: s.referenceStatus === "approved" ? (s.specs ?? null) : null,
        })),
        parts,
        more: others.filter((o) => o.slug !== slug),
      };
    }),
  );
}

/** An approved reference screen, as `find_references` serves it to agents (for /design). */
export interface DesignReference {
  /** `site/screen`: the id agents pass to `check_design({ references })`. */
  id: string;
  site: { slug: string; name: string; logo: LogoView | null };
  title: string;
  image: string;
  imageDark: string | null;
  width: number;
  height: number;
  why: string[];
  specs: ScreenSpecs | null;
  mode: string | null;
  density: string | null;
  sourceUrl: string;
  capturedAt: string;
}

/**
 * Approved reference screens for each pattern, one per product, screens whose main pattern is the
 * requested one first (the same records `find_references` serves). Empty without a database.
 */
export function getDesignReferences(
  patterns: readonly ScreenPattern[],
  perPattern = 3,
): Promise<{ byPattern: Record<string, DesignReference[]>; total: number }> {
  const empty = {
    byPattern: Object.fromEntries(patterns.map((p) => [p, [] as DesignReference[]])),
    total: 0,
  };
  return safe("getDesignReferences", empty, async (db) => {
    const rows = await db
      .select({ screen: siteScreens, site: sites })
      .from(siteScreens)
      .innerJoin(sites, eq(siteScreens.siteSlug, sites.slug))
      .where(and(eq(siteScreens.referenceStatus, "approved"), eq(sites.archived, false)))
      .orderBy(asc(sites.position), asc(sites.name), asc(siteScreens.position));
    const out: Record<string, DesignReference[]> = {};
    for (const pattern of patterns) {
      const hits = rows
        .filter(
          (r) => (r.screen.patterns ?? []).includes(pattern) && previewAsset(r.screen.imageLight),
        )
        .sort(
          (a, b) =>
            Number((b.screen.patterns ?? [])[0] === pattern) -
            Number((a.screen.patterns ?? [])[0] === pattern),
        );
      const seen = new Set<string>();
      out[pattern] = hits
        .filter((r) => !seen.has(r.site.slug) && seen.add(r.site.slug))
        .slice(0, perPattern)
        .map(({ screen: s, site }) => ({
          id: `${site.slug}/${s.slug}`,
          site: { slug: site.slug, name: site.name, logo: logoOf(site.logo) },
          title: s.title,
          image: previewAsset(s.imageLight),
          imageDark: previewAsset(s.imageDark) || null,
          width: s.width,
          height: s.height,
          why: s.why ?? [],
          specs: s.specs ?? null,
          mode: s.mode ?? null,
          density: s.density ?? null,
          sourceUrl: s.sourceUrl,
          capturedAt: s.capturedAt.toISOString(),
        }));
    }
    return { byPattern: out, total: rows.length };
  });
}

/** Approved parts of one component type, for the "Seen in" strip on /compare/$type. */
export function getSeenIn(type: string, limit = 8): Promise<SeenInPart[]> {
  if (!isDbConfigured()) return Promise.resolve([]);
  return seenInCache.getOrLoad(`${type}:${limit}`, () =>
    safe("getSeenIn", [], async (db) =>
      (await galleryParts(db, type, limit)).map((p) => ({ ...p, url: sitePath(p.site, p.key) })),
    ),
  );
}

export interface SiteSearchHit {
  id: string;
  title: string;
  sub: string;
  url: string;
  logo: LogoView | null;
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
        .select({
          part: siteParts,
          screen: siteScreens.slug,
          siteName: sites.name,
          siteLogo: sites.logo,
        })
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
        logo: logoOf(s.logo),
      })),
      ...partRows.map(({ part, screen, siteName, siteLogo }) => ({
        id: `site:${part.id}`,
        title: `${siteName}: ${part.label}`,
        sub: `${typeLabel(part.componentType)} in a real product`,
        url: sitePath(part.siteSlug, `${screen}/${part.slug}`),
        logo: logoOf(siteLogo),
      })),
    ].slice(0, limit);
  });
}

export function getSitesSitemapEntries(): Promise<{ path: string; lastmod: string | null }[]> {
  if (!isDbConfigured()) return Promise.resolve([]);
  return sitesSitemapCache.getOrLoad("sites-sitemap", () =>
    safe("getSitesSitemapEntries", [], async (db) => {
      const rows = await db
        .select({ slug: sites.slug, updatedAt: sites.updatedAt })
        .from(sites)
        .where(eq(sites.archived, false));
      return rows.map((r) => ({ path: sitePath(r.slug), lastmod: r.updatedAt.toISOString() }));
    }),
  );
}
