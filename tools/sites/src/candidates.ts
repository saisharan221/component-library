/**
 * The previews a part can be matched against: every live preview, with its type and thumbnails.
 *
 *   bun run candidates -- --out .cache/candidates.json             from app.previews (DATABASE_URL)
 *   bun run candidates -- --manifest https://previews.kesai.dev/manifest.json --out ...
 *
 * The database is the source of truth (what the site actually shows). The public manifest is a
 * credential-free fallback for local work; it can be partial after an `--only` preview build.
 */
import fs from "node:fs";
import path from "node:path";
import { getServerEnv } from "@cc/config";
import { asc, eq, libraries, previews, withDbClient } from "@cc/db";
import { z } from "zod";
import { flagValue } from "./paths.ts";

export const candidateSchema = z.object({
  id: z.string(),
  type: z.string(),
  title: z.string(),
  library: z.string(),
  /** Paths on the preview origin (relative). */
  thumbLight: z.string().nullable(),
  thumbDark: z.string().nullable(),
});
export type Candidate = z.infer<typeof candidateSchema>;
export const candidatesFileSchema = z.object({
  generatedAt: z.string(),
  source: z.string(),
  candidates: z.array(candidateSchema),
});
export type CandidatesFile = z.infer<typeof candidatesFileSchema>;

/**
 * Previews that open themselves (`autoOpen`) are shown open on Kesai, and their thumbnail has an
 * open-state sibling (`-open-light.webp`): match against what people actually see.
 */
export function openThumb(path: string | null, autoOpen: boolean, mode: "light" | "dark") {
  if (!path || !autoOpen) return path;
  const suffix = `-${mode}.webp`;
  return path.endsWith(suffix) ? `${path.slice(0, -suffix.length)}-open-${mode}.webp` : path;
}

interface ManifestItem {
  title?: string | null;
  componentType?: string | null;
  thumbs?: { light?: string; dark?: string };
}
interface Manifest {
  libraries: Record<
    string,
    { name?: string; status?: string; items?: Record<string, ManifestItem> }
  >;
}

export function candidatesFromManifest(
  manifest: Manifest,
  open: Record<string, Record<string, unknown>> = {},
): Candidate[] {
  const out: Candidate[] = [];
  for (const [slug, lib] of Object.entries(manifest.libraries)) {
    for (const [name, item] of Object.entries(lib.items ?? {})) {
      if (!item.componentType || !item.thumbs?.light) continue;
      const autoOpen = Boolean(open[slug]?.[name]);
      out.push({
        id: `${slug}/${name}`,
        type: item.componentType,
        title: item.title ?? name,
        library: lib.name ?? slug,
        thumbLight: openThumb(item.thumbs.light ?? null, autoOpen, "light"),
        thumbDark: openThumb(item.thumbs.dark ?? null, autoOpen, "dark"),
      });
    }
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

async function fromManifestUrl(url: string): Promise<Candidate[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  const manifest = (await res.json()) as Manifest;
  const base = url.replace(/manifest\.json$/, "");
  const open: Record<string, Record<string, unknown>> = {};
  for (const slug of Object.keys(manifest.libraries)) {
    const sidecar = await fetch(`${base}${slug}/open.json`);
    if (sidecar.ok) open[slug] = (await sidecar.json()) as Record<string, unknown>;
  }
  return candidatesFromManifest(manifest, open);
}

async function fromDatabase(databaseUrl: string): Promise<Candidate[]> {
  return withDbClient(databaseUrl, async (db) => {
    const rows = await db
      .select({
        id: previews.id,
        type: previews.componentType,
        title: previews.title,
        library: libraries.name,
        thumbLight: previews.thumbLight,
        thumbDark: previews.thumbDark,
        autoOpen: previews.autoOpen,
      })
      .from(previews)
      .leftJoin(libraries, eq(previews.librarySlug, libraries.slug))
      .where(eq(libraries.archived, false))
      .orderBy(asc(previews.id));
    return rows
      .filter((r) => r.thumbLight)
      .map((r) => ({
        id: r.id,
        type: r.type,
        title: r.title,
        library: r.library ?? r.id.split("/")[0] ?? r.id,
        thumbLight: openThumb(r.thumbLight, r.autoOpen, "light"),
        thumbDark: openThumb(r.thumbDark, r.autoOpen, "dark"),
      }));
  });
}

export function readCandidates(file: string): CandidatesFile {
  return candidatesFileSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
}

async function main() {
  const argv = process.argv.slice(2);
  const out = flagValue(argv, "out");
  if (!out) throw new Error("Pass --out <file>");
  const manifest = flagValue(argv, "manifest");
  let candidates: Candidate[];
  let source: string;
  if (manifest) {
    candidates = await fromManifestUrl(manifest);
    source = manifest;
  } else {
    const env = getServerEnv();
    const url = env.DATABASE_URL ?? env.DIRECT_DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set (or pass --manifest <url>)");
    candidates = await fromDatabase(url);
    source = "app.previews";
  }
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  const file: CandidatesFile = { generatedAt: new Date().toISOString(), source, candidates };
  fs.writeFileSync(out, `${JSON.stringify(file, null, 2)}\n`);
  const types = new Set(candidates.map((c) => c.type)).size;
  console.log(`[candidates] ${candidates.length} previews across ${types} types from ${source}`);
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
