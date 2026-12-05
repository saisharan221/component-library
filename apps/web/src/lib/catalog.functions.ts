// Client-safe server functions for route loaders. The `.server.ts` imports are only referenced
// inside handlers, which the Start compiler strips from the client bundle (RPC stubs remain).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  type ChromeSummary,
  getCatalogNav,
  getChromeSummary,
  getCompareHubData,
  getComparePageData,
  getComponentDetail,
  getComponentTypePageData,
  getLandingData,
  getLibraryDetail,
  getLibraryFacets,
  getOverviewStats,
  getPreviewsByIds,
  getRootShellData,
  listCompareSets,
  listComponentTypes,
  listLibraries,
  type SearchHit,
  searchCatalog,
} from "./catalog.server.ts";
import { isDbConfigured } from "./db.server.ts";
import { getClerkPublishableKey, serverEnv } from "./env.server.ts";
import { previewIdsInput } from "./schemas.ts";

const slugSchema = z.string().trim().min(1).max(200);

export const fetchOverview = createServerFn({ method: "GET" }).handler(async () => ({
  dbConfigured: isDbConfigured(),
  stats: await getOverviewStats(),
}));

export const fetchCompareSets = createServerFn({ method: "GET" }).handler(async () => ({
  dbConfigured: isDbConfigured(),
  sets: await listCompareSets(),
}));

export const fetchComparePage = createServerFn({ method: "GET" })
  .validator(z.object({ type: slugSchema }))
  .handler(async ({ data }) => ({
    dbConfigured: isDbConfigured(),
    page: await getComparePageData(data.type),
  }));

export const fetchLibraries = createServerFn({ method: "GET" }).handler(async () => ({
  dbConfigured: isDbConfigured(),
  libraries: await listLibraries(),
}));

export const fetchLibraryDetail = createServerFn({ method: "GET" })
  .validator(z.object({ slug: slugSchema }))
  .handler(async ({ data }) => ({
    dbConfigured: isDbConfigured(),
    detail: await getLibraryDetail(data.slug),
  }));

export const fetchComponentDetail = createServerFn({ method: "GET" })
  .validator(z.object({ lib: slugSchema, item: z.string().trim().min(1).max(400) }))
  .handler(async ({ data }) => ({
    dbConfigured: isDbConfigured(),
    detail: await getComponentDetail(data.lib, data.item),
  }));

export const fetchPreviewsByIds = createServerFn({ method: "POST" })
  .validator(previewIdsInput)
  .handler(({ data }) => getPreviewsByIds(data.ids));

const typeSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9-]+$/);

export interface ChromeData extends ChromeSummary {
  /** `owner/repo` for the footer's GitHub link. */
  githubRepo: string;
  /** Where the blog lives, when a CMS is configured; null hides blog links. */
  cmsOrigin: string | null;
}

/** Header, rail and footer data (counts, popular comparisons, top libraries). */
export const fetchChromeSummary = createServerFn({ method: "GET" }).handler(
  async (): Promise<ChromeData> => {
    const env = serverEnv();
    return {
      ...(await getChromeSummary()),
      githubRepo: env.GITHUB_REPO,
      cmsOrigin:
        env.CMS_ORIGIN ??
        (env.WEBFLOW_API_TOKEN && env.WEBFLOW_COLLECTION_ID ? "https://api.webflow.com" : null),
    };
  },
);

export const fetchLandingData = createServerFn({ method: "GET" }).handler(async () => ({
  ...(await getLandingData()),
  dbConfigured: isDbConfigured(),
}));

export const fetchCompareHub = createServerFn({ method: "GET" }).handler(async () => ({
  dbConfigured: isDbConfigured(),
  sets: await getCompareHubData(),
}));

/** Root shell payload (auth key, chrome summary, sidebar nav, library facets) in one RPC + one DB call. */
export const fetchRootShell = createServerFn({ method: "GET" }).handler(async () => {
  const env = serverEnv();
  const shell = await getRootShellData();
  return {
    clerkPublishableKey: getClerkPublishableKey(env),
    chrome: {
      ...shell.chrome,
      githubRepo: env.GITHUB_REPO,
      cmsOrigin:
        env.CMS_ORIGIN ??
        (env.WEBFLOW_API_TOKEN && env.WEBFLOW_COLLECTION_ID ? "https://api.webflow.com" : null),
    } satisfies ChromeData,
    navTypes: shell.navTypes,
    libraryFacets: shell.libraryFacets,
  };
});

/** Types with counts for the /compare and /components sidebar (no tiles; cached per isolate). */
export const fetchCatalogNav = createServerFn({ method: "GET" }).handler(async () => {
  const [types, libraryFacets] = await Promise.all([getCatalogNav(), getLibraryFacets()]);
  return { types, libraryFacets };
});

export const fetchComponentTypes = createServerFn({ method: "GET" }).handler(async () => ({
  dbConfigured: isDbConfigured(),
  types: await listComponentTypes(),
}));

export const fetchComponentTypePage = createServerFn({ method: "GET" })
  .validator(z.object({ type: typeSchema }))
  .handler(async ({ data }) => ({
    dbConfigured: isDbConfigured(),
    page: await getComponentTypePageData(data.type),
  }));

/** How many hits the shareable `/search` page shows (⌘K keeps its shorter list). */
const SEARCH_PAGE_LIMIT = 40;

export interface SearchPageData {
  q: string;
  dbConfigured: boolean;
  results: SearchHit[];
  /** Popular comparisons for the empty state (and the no-results state). */
  popularSets: { type: string; label: string; libraryCount: number }[];
}

/** `/search?q=` results, plus popular comparisons to jump into when the query is empty. */
export const fetchSearchResults = createServerFn({ method: "GET" })
  .validator(z.object({ q: z.string().max(200).default("") }))
  .handler(async ({ data }): Promise<SearchPageData> => {
    const q = data.q.trim().slice(0, 64);
    const results = q ? await searchCatalog(q, SEARCH_PAGE_LIMIT) : [];
    // Only the empty and no-match states show popular comparisons.
    const sets = results.length ? [] : await listCompareSets();
    return {
      q,
      dbConfigured: isDbConfigured(),
      results,
      popularSets: sets.slice(0, 8).map((s) => ({
        type: s.type,
        label: s.label,
        libraryCount: s.libraryCount,
      })),
    };
  });
