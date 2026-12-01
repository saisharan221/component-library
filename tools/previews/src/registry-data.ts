/**
 * Registry data source for the preview pipeline.
 *
 * The `.mjs` pipeline reads `libraries.json` + `items/<slug>.json` from `REGISTRY_DATA_DIR`
 * (the layout written by `tools/registry --out`). When no such directory is given but
 * `DATABASE_URL` is configured, the registry is exported from `@cc/db` (`app.libraries`,
 * `app.items`) into that layout first.
 */
import fs from "node:fs";
import path from "node:path";
import type { ServerEnv } from "@cc/config";
import { asc, type Item, items, type Library, libraries, withDbClient } from "@cc/db";
import { DB_EXPORT_DIR } from "./paths.ts";

/** Library record in the pipeline's JSON shape (a subset of the registry dump). */
export interface PipelineLibrary {
  slug: string;
  name: string;
  namespace: string | null;
  homepage: string | null;
  description: string | null;
  adapter: string;
  framework: string | null;
  featured: boolean;
  curated: boolean;
  licence: string | null;
  licenceName: string | null;
  licenceClass: string;
  previewable: boolean;
  pricing: string | null;
  author: string | null;
  repo: string | null;
  itemCount: number;
  ranking: { score: number; itemCount: number };
  ingest: { status: "ok" };
  github: { repo: string; stars: number | null; pushedAt: string | null; archived: boolean } | null;
}

export interface PipelineItem {
  name: string;
  title: string | null;
  description: string | null;
  componentType: string | null;
  role: string | null;
  installCmd: string | null;
  dependencies: string[];
  fileCount: number;
}

export function toPipelineLibrary(row: Library): PipelineLibrary {
  return {
    slug: row.slug,
    name: row.name,
    namespace: row.namespace,
    homepage: row.homepage,
    description: row.description,
    adapter: row.adapter,
    framework: row.framework,
    featured: row.featured,
    curated: row.curated,
    licence: row.licence,
    licenceName: row.licenceName,
    licenceClass: row.licenceClass,
    previewable: row.previewable,
    pricing: row.pricing,
    author: row.author,
    repo: row.repo,
    itemCount: row.itemCount,
    ranking: { score: row.rankingScore, itemCount: row.itemCount },
    // Only successfully ingested libraries are upserted into the database.
    ingest: { status: "ok" },
    github: row.repo
      ? {
          repo: row.repo,
          stars: row.stars,
          pushedAt: row.pushedAt?.toISOString() ?? null,
          archived: row.archived,
        }
      : null,
  };
}

export function toPipelineItem(row: Item): PipelineItem {
  return {
    name: row.name,
    title: row.title,
    description: row.description,
    componentType: row.componentType,
    role: row.role,
    installCmd: row.installCmd,
    dependencies: row.dependencies,
    fileCount: row.fileCount,
  };
}

/** Write the registry from `@cc/db` into `dir` in the pipeline's JSON layout. */
export async function exportRegistryFromDb(databaseUrl: string, dir = DB_EXPORT_DIR) {
  const { libs, rows } = await withDbClient(databaseUrl, async (db) => ({
    libs: await db.select().from(libraries).orderBy(asc(libraries.slug)),
    rows: await db.select().from(items).orderBy(asc(items.librarySlug), asc(items.name)),
  }));
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, "items"), { recursive: true });
  fs.writeFileSync(path.join(dir, "libraries.json"), JSON.stringify(libs.map(toPipelineLibrary)));
  const bySlug = new Map<string, PipelineItem[]>();
  for (const row of rows) {
    const list = bySlug.get(row.librarySlug) ?? [];
    list.push(toPipelineItem(row));
    bySlug.set(row.librarySlug, list);
  }
  for (const [slug, list] of bySlug) {
    fs.writeFileSync(path.join(dir, "items", `${slug}.json`), JSON.stringify(list));
  }
  return { dir, libraries: libs.length, items: rows.length };
}

/**
 * Resolve the directory the pipeline reads: `REGISTRY_DATA_DIR` if set, otherwise an export of
 * `@cc/db` when `DATABASE_URL` is configured. Throws a readable error when neither is available.
 */
export async function resolveRegistryDataDir(
  env: Pick<ServerEnv, "DATABASE_URL" | "DIRECT_DATABASE_URL">,
  registryDataDir = process.env.REGISTRY_DATA_DIR,
): Promise<string> {
  if (registryDataDir) {
    const dir = path.resolve(registryDataDir);
    if (!fs.existsSync(path.join(dir, "libraries.json"))) {
      throw new Error(`REGISTRY_DATA_DIR=${dir} has no libraries.json`);
    }
    return dir;
  }
  const databaseUrl = env.DIRECT_DATABASE_URL ?? env.DATABASE_URL;
  if (databaseUrl) {
    const result = await exportRegistryFromDb(databaseUrl);
    console.log(
      `[previews] exported ${result.libraries} libraries / ${result.items} items from @cc/db`,
    );
    return result.dir;
  }
  throw new Error(
    "No registry data: set REGISTRY_DATA_DIR (a `tools/registry --out` dump) or DATABASE_URL.",
  );
}
