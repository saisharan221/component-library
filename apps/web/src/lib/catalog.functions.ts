// Client-safe server functions for route loaders. The `.server.ts` imports are only referenced
// inside handlers, which the Start compiler strips from the client bundle (RPC stubs remain).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  getComparePageData,
  getComponentDetail,
  getLibraryDetail,
  getOverviewStats,
  getPreviewsByIds,
  listCompareSets,
  listLibraries,
} from "./catalog.server.ts";
import { isDbConfigured } from "./db.server.ts";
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
