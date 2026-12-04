// Client-safe server functions for the /sites routes and the "Seen in" strip. The `.server.ts`
// imports are only referenced inside handlers, which the Start compiler strips from the client.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { isDbConfigured } from "./db.server.ts";
import { serverEnv } from "./env.server.ts";
import { getDesignReferences, getSeenIn, getSitePage, listSites } from "./sites.server.ts";

const slug = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[a-z0-9-]+$/);

export const fetchSites = createServerFn({ method: "GET" }).handler(async () => ({
  dbConfigured: isDbConfigured(),
  ...(await listSites()),
}));

export const fetchSitePage = createServerFn({ method: "GET" })
  .validator(z.object({ slug }))
  .handler(async ({ data }) => ({
    dbConfigured: isDbConfigured(),
    page: await getSitePage(data.slug),
  }));

export const fetchSeenIn = createServerFn({ method: "GET" })
  .validator(
    z.object({
      type: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .regex(/^[a-z0-9-]+$/),
    }),
  )
  .handler(({ data }) => getSeenIn(data.type));

/** Reference screens shown on /design, by the patterns its examples use. */
export const DESIGN_PATTERNS = ["dashboard", "settings", "pricing"] as const;

export const fetchDesignPage = createServerFn({ method: "GET" }).handler(async () => ({
  ...(await getDesignReferences(DESIGN_PATTERNS)),
  githubRepo: serverEnv().GITHUB_REPO,
}));
