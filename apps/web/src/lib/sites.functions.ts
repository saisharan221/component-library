// Client-safe server functions for the /sites routes and the "Seen in" strip. The `.server.ts`
// imports are only referenced inside handlers, which the Start compiler strips from the client.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { isDbConfigured } from "./db.server.ts";
import { getSeenIn, getSitePage, listSites } from "./sites.server.ts";

const slug = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[a-z0-9-]+$/);

export const fetchSites = createServerFn({ method: "GET" }).handler(async () => ({
  dbConfigured: isDbConfigured(),
  sites: await listSites(),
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
