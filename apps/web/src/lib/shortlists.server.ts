// Cloud-synced shortlists for signed-in Clerk users. Server-only: called from the server functions
// in `shortlists.functions.ts`, which are what client components import.
import { env as cfEnv } from "cloudflare:workers";
import type { CompareEntry } from "@cc/core";
import { and, asc, count, desc, eq, inArray, previews, shortlistItems, shortlists } from "@cc/db";
import { getRequest, setResponseHeader, setResponseStatus } from "@tanstack/react-start/server";
import type { z } from "zod";
import { currentUserId } from "./auth.server.ts";
import { getPreviewsByIds } from "./catalog.server.ts";
import { isDbConfigured, withDb } from "./db.server.ts";
import { RATE_LIMIT_WINDOW_SECONDS, rateLimitExceeded } from "./rate-limit.ts";
import type { saveShortlistInput } from "./schemas.ts";

/** Hard cap per signed-in user to match `listMyShortlists` and prevent unbounded DB growth. */
export const MAX_SHORTLISTS_PER_USER = 50;

export interface SavedShortlist {
  id: string;
  slug: string;
  title: string;
  isPublic: boolean;
  createdAt: string;
  previewIds: string[];
}

export type ShortlistResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** A clean, URL-safe slug: the title's words plus a short random suffix. */
export function shortlistSlug(title: string): string {
  const base =
    title
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48)
      .replace(/-+$/, "") || "shortlist";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  const suffix = Array.from(bytes, (b) => (b % 36).toString(36)).join("");
  return `${base}-${suffix}`;
}

export async function listMyShortlists(): Promise<SavedShortlist[]> {
  const userId = await currentUserId();
  if (!userId || !isDbConfigured()) return [];
  try {
    const rows =
      (await withDb(async (db) => {
        const lists = await db
          .select()
          .from(shortlists)
          .where(eq(shortlists.clerkUserId, userId))
          .orderBy(desc(shortlists.createdAt))
          .limit(50);
        if (!lists.length) return [];
        const itemRows = await db
          .select()
          .from(shortlistItems)
          .where(
            inArray(
              shortlistItems.shortlistId,
              lists.map((l) => l.id),
            ),
          )
          .orderBy(asc(shortlistItems.position));
        return lists.map((l) => ({
          id: l.id,
          slug: l.slug,
          title: l.title,
          isPublic: l.isPublic,
          createdAt: l.createdAt.toISOString(),
          previewIds: itemRows.filter((i) => i.shortlistId === l.id).map((i) => i.previewId),
        }));
      })) ?? [];
    return rows;
  } catch (error) {
    console.error("[shortlists] list failed", error);
    return [];
  }
}

export async function saveShortlist(
  input: z.output<typeof saveShortlistInput>,
): Promise<ShortlistResult<{ id: string; slug: string }>> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Sign in to save shortlists to your account." };
  if (await rateLimitExceeded(cfEnv.SUBMIT_RATE_LIMITER, getRequest())) {
    setResponseStatus(429);
    setResponseHeader("Retry-After", String(RATE_LIMIT_WINDOW_SECONDS));
    setResponseHeader("cache-control", "no-store");
    return { ok: false, error: "Too many saves. Retry in 60 seconds." };
  }
  if (!isDbConfigured()) return { ok: false, error: "Saving isn't available right now." };
  try {
    const saved = await withDb((db) =>
      db.transaction(async (tx) => {
        const [owned] = await tx
          .select({ n: count() })
          .from(shortlists)
          .where(eq(shortlists.clerkUserId, userId));
        if (Number(owned?.n ?? 0) >= MAX_SHORTLISTS_PER_USER) {
          return { limitExceeded: true as const };
        }
        const wanted = [...new Set(input.previewIds)];
        const existing = await tx
          .select({ id: previews.id })
          .from(previews)
          .where(inArray(previews.id, wanted));
        const known = new Set(existing.map((r) => r.id));
        const ids = wanted.filter((id) => known.has(id));
        if (!ids.length) return null;
        const [row] = await tx
          .insert(shortlists)
          .values({
            clerkUserId: userId,
            slug: shortlistSlug(input.title),
            title: input.title,
            isPublic: input.isPublic,
          })
          .returning({ id: shortlists.id, slug: shortlists.slug });
        if (!row) throw new Error("insert returned no row");
        await tx
          .insert(shortlistItems)
          .values(ids.map((previewId, position) => ({ shortlistId: row.id, previewId, position })));
        return { limitExceeded: false as const, row };
      }),
    );
    if (!saved) return { ok: false, error: "None of these components are in the catalog." };
    if (saved.limitExceeded) {
      return {
        ok: false,
        error: `You can save up to ${MAX_SHORTLISTS_PER_USER} shortlists. Delete an old one to save another.`,
      };
    }
    return { ok: true, value: saved.row };
  } catch (error) {
    console.error("[shortlists] save failed", error);
    return { ok: false, error: "Couldn't save the shortlist. Try again." };
  }
}

export async function deleteShortlist(id: string): Promise<ShortlistResult<{ id: string }>> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Sign in to manage your shortlists." };
  if (!isDbConfigured()) return { ok: false, error: "Saving isn't available right now." };
  try {
    const deleted = await withDb((db) =>
      db
        .delete(shortlists)
        .where(and(eq(shortlists.id, id), eq(shortlists.clerkUserId, userId)))
        .returning({ id: shortlists.id }),
    );
    if (!deleted?.length) return { ok: false, error: "Shortlist not found." };
    return { ok: true, value: { id } };
  } catch (error) {
    console.error("[shortlists] delete failed", error);
    return { ok: false, error: "Couldn't delete the shortlist. Try again." };
  }
}

export interface PublicShortlist {
  slug: string;
  title: string;
  entries: CompareEntry[];
}

export async function getPublicShortlist(slug: string): Promise<PublicShortlist | null> {
  try {
    const found = await withDb(async (db) => {
      const [list] = await db
        .select()
        .from(shortlists)
        .where(and(eq(shortlists.slug, slug), eq(shortlists.isPublic, true)))
        .limit(1);
      if (!list) return null;
      const itemRows = await db
        .select({ previewId: shortlistItems.previewId })
        .from(shortlistItems)
        .where(eq(shortlistItems.shortlistId, list.id))
        .orderBy(asc(shortlistItems.position));
      return { slug: list.slug, title: list.title, ids: itemRows.map((r) => r.previewId) };
    });
    if (!found) return null;
    return { slug: found.slug, title: found.title, entries: await getPreviewsByIds(found.ids) };
  } catch (error) {
    console.error("[shortlists] public read failed", error);
    return null;
  }
}
