// Client-safe server functions for route loaders. The `.server.ts` imports are only referenced
// inside handlers, which the Start compiler strips from the client bundle (RPC stubs remain).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  type ChromeSummary,
  getChromeSummary,
  getCompareHubData,
  getComparePageData,
  getComponentDetail,
  getComponentTypePageData,
  getLandingData,
  getLibraryDetail,
  getOverviewStats,
  getPreviewsByIds,
  listCompareSets,
  listComponentTypes,
  listLibraries,
} from "./catalog.server.ts";
import { isDbConfigured } from "./db.server.ts";
import { serverEnv } from "./env.server.ts";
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
      cmsOrigin: env.CMS_ORIGIN ?? null,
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
