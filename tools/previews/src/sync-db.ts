/**
 * Upsert passing previews from `dist/manifest.json` into `app.previews`.
 *
 *   bun run sync-db             upsert (idempotent: ON CONFLICT (id) DO UPDATE)
 *   bun run sync-db --dry-run   map and validate the manifest without touching the database
 *
 * Rows whose library is not in `app.libraries` are skipped (foreign key), with a warning.
 */
import fs from "node:fs";
import path from "node:path";
import { getServerEnv } from "@cc/config";
import type { PreviewTone } from "@cc/core/types";
import {
  and,
  eq,
  inArray,
  libraries,
  type NewPreview,
  not,
  previews,
  sql,
  withDbClient,
} from "@cc/db";
import { type ManifestSidecars, manifestToPreviews, type PreviewManifest } from "./manifest.ts";
import { DIST_DIR, hasFlag, MANIFEST_PATH } from "./paths.ts";

const BATCH = 200;

/** Every column except the primary key is refreshed on conflict. */
const UPDATE_COLUMNS = [
  "librarySlug",
  "itemName",
  "title",
  "description",
  "componentType",
  "role",
  "adapter",
  "previewPath",
  "thumbLight",
  "thumbDark",
  "thumbPhone",
  "cardLight",
  "cardDark",
  "heightDesktop",
  "heightPhone",
  "sizeTotalGzipKb",
  "sizeIncrementalGzipKb",
  "facts",
  "credit",
  "tone",
  "installCmd",
  "sourceFile",
  "autoOpen",
] as const satisfies readonly (keyof NewPreview)[];

const readJson = <T>(file: string): T | undefined =>
  fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as T) : undefined;

export function readManifest(file = MANIFEST_PATH): PreviewManifest {
  const manifest = readJson<PreviewManifest>(file);
  if (!manifest?.libraries) throw new Error(`No preview manifest at ${file}`);
  return manifest;
}

/** Read `tones.json` / `open.json` sidecars for every library in the manifest. */
export function readSidecars(manifest: PreviewManifest, distDir = DIST_DIR): ManifestSidecars {
  const tones: NonNullable<ManifestSidecars["tones"]> = {};
  const open: NonNullable<ManifestSidecars["open"]> = {};
  for (const slug of Object.keys(manifest.libraries)) {
    const t = readJson<Record<string, PreviewTone>>(path.join(distDir, slug, "tones.json"));
    const o = readJson<Record<string, { height: number } | null>>(
      path.join(distDir, slug, "open.json"),
    );
    if (t) tones[slug] = t;
    if (o) open[slug] = o;
  }
  return { tones, open };
}

/** Slugs whose build completed cleanly (`status === "ok"`), safe to reconcile stale items for. */
export function completeLibrarySlugs(manifest: PreviewManifest): string[] {
  return Object.entries(manifest.libraries)
    .filter(([, lib]) => lib.status === "ok")
    .map(([slug]) => slug);
}

async function sync(databaseUrl: string, manifest: PreviewManifest, rows: NewPreview[]) {
  return withDbClient(
    databaseUrl,
    async (db) => {
      const completeSlugs = completeLibrarySlugs(manifest);
      const slugs = [...new Set([...rows.map((r) => r.librarySlug), ...completeSlugs])];
      const known = new Set(
        slugs.length
          ? (
              await db
                .select({ slug: libraries.slug })
                .from(libraries)
                .where(inArray(libraries.slug, slugs))
            ).map((r) => r.slug)
          : [],
      );
      const missing = slugs.filter((s) => !known.has(s));
      if (missing.length) {
        console.warn(
          `[sync-db] skipping ${missing.length} libraries not in app.libraries: ${missing.join(", ")}`,
        );
      }
      const valid = rows.filter((r) => known.has(r.librarySlug));
      const byLib = new Map<string, NewPreview[]>();
      for (const row of valid) {
        const list = byLib.get(row.librarySlug) ?? [];
        list.push(row);
        byLib.set(row.librarySlug, list);
      }
      const reconcileSet = new Set(completeSlugs.filter((s) => known.has(s)));
      const set = Object.fromEntries(
        UPDATE_COLUMNS.map((key) => [key, sql.raw(`excluded."${previews[key].name}"`)]),
      );

      let deleted = 0;
      for (const slug of new Set([...byLib.keys(), ...reconcileSet])) {
        const libRows = byLib.get(slug) ?? [];
        await db.transaction(async (tx) => {
          for (let i = 0; i < libRows.length; i += BATCH) {
            await tx
              .insert(previews)
              .values(libRows.slice(i, i + BATCH))
              .onConflictDoUpdate({ target: previews.id, set });
          }
          // Only remove stale rows when this library completed cleanly (`status === "ok"`).
          // Failed, skipped, or out-of-scope libraries keep their previously passing previews.
          if (reconcileSet.has(slug)) {
            const keepIds = libRows.map((r) => r.id);
            const condition = keepIds.length
              ? and(eq(previews.librarySlug, slug), not(inArray(previews.id, keepIds)))
              : eq(previews.librarySlug, slug);
            const removed = await tx
              .delete(previews)
              .where(condition)
              .returning({ id: previews.id });
            deleted += removed.length;
          }
        });
      }
      return { upserted: valid.length, deleted, skipped: rows.length - valid.length };
    },
    { max: 1 },
  );
}

async function main() {
  const dryRun = hasFlag(process.argv, "dry-run");
  const manifest = readManifest();
  const rows = manifestToPreviews(manifest, readSidecars(manifest));
  const libs = new Set(rows.map((r) => r.librarySlug)).size;
  console.log(`[sync-db] ${rows.length} passing previews across ${libs} libraries`);
  if (dryRun) {
    if (rows[0]) console.log(JSON.stringify(rows[0], null, 2));
    console.log("[sync-db] dry run: database not touched");
    return;
  }
  const env = getServerEnv();
  const databaseUrl = env.DATABASE_URL ?? env.DIRECT_DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL (or DIRECT_DATABASE_URL) is not set");
  const result = await sync(databaseUrl, manifest, rows);
  console.log(
    `[sync-db] upserted ${result.upserted}, deleted ${result.deleted}, skipped ${result.skipped}`,
  );
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
