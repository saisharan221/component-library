/**
 * Turn `content/` into a publishable bundle, with no credentials and no network:
 *
 *   dist/sites/<site>/<screen>-<variant>-<hash>.webp   screenshots under content-hashed keys
 *   dist/sites/<site>/<screen>-thumb-<hash>.webp       960px gallery card (desktop light)
 *   dist/rows.json                                     sites, screens and parts for the database
 *
 *   bun run build-sites [--only grafana,gitlab]
 *
 * Hashed keys never change content, so R2 serves them as immutable and a re-publish of the same
 * content uploads nothing new.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { ScreenVariant } from "@cc/core/sites";
import type { NewSite, NewSitePart, NewSiteScreen } from "@cc/db";
import sharp from "sharp";
import { imageFile, loadSites, type Site } from "./content.ts";
import { CONTENT_DIR, DIST_DIR, onlyList } from "./paths.ts";

export const THUMB_WIDTH = 960;

/** JSON-safe rows (dates as ISO strings), exactly what publish writes. */
export interface Rows {
  generatedAt: string;
  sites: Omit<NewSite, "updatedAt">[];
  screens: (Omit<NewSiteScreen, "updatedAt" | "capturedAt"> & { capturedAt: string })[];
  parts: Omit<NewSitePart, "updatedAt">[];
}

export function shortHash(data: Buffer): string {
  return crypto.createHash("sha256").update(data).digest("hex").slice(0, 10);
}

/** `sites/<site>/<screen>-<variant>-<hash>.webp` */
export function imageKey(site: string, screen: string, variant: string, hash: string): string {
  return `sites/${site}/${screen}-${variant}-${hash}.webp`;
}

interface Files {
  /** R2 key → bytes. */
  put(key: string, data: Buffer): void;
}

export async function buildSite(
  site: Site,
  files: Files,
  contentDir = CONTENT_DIR,
): Promise<Omit<Rows, "generatedAt">> {
  const screens: Rows["screens"] = [];
  const parts: Rows["parts"] = [];
  for (const [i, screen] of site.screens.entries()) {
    if (
      !screen.variants.includes("light") ||
      !screen.width ||
      !screen.height ||
      !screen.capturedAt
    ) {
      throw new Error(`${site.slug}/${screen.slug} is not captured yet`);
    }
    const keys: Partial<Record<ScreenVariant | "thumb", string>> = {};
    for (const variant of screen.variants) {
      const data = fs.readFileSync(imageFile(site.slug, screen.slug, variant, contentDir));
      const key = imageKey(site.slug, screen.slug, variant, shortHash(data));
      files.put(key, data);
      keys[variant] = key;
    }
    const thumb = await sharp(
      fs.readFileSync(imageFile(site.slug, screen.slug, "light", contentDir)),
    )
      .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
      .webp({ quality: 72, effort: 6 })
      .toBuffer();
    keys.thumb = imageKey(site.slug, screen.slug, "thumb", shortHash(thumb));
    files.put(keys.thumb, thumb);
    const screenId = `${site.slug}/${screen.slug}`;
    screens.push({
      id: screenId,
      siteSlug: site.slug,
      slug: screen.slug,
      title: screen.title,
      position: i,
      imageLight: keys.light ?? "",
      imageDark: keys.dark ?? null,
      imagePhone: keys.phone ?? null,
      thumb: keys.thumb,
      width: screen.width,
      height: screen.height,
      phoneWidth: keys.phone ? (screen.phoneWidth ?? null) : null,
      phoneHeight: keys.phone ? (screen.phoneHeight ?? null) : null,
      capturedAt: screen.capturedAt,
      sourceUrl: screen.url,
    });
    for (const [j, part] of screen.parts.entries()) {
      if (!part.box) continue;
      parts.push({
        id: `${screenId}/${part.slug}`,
        screenId,
        siteSlug: site.slug,
        slug: part.slug,
        label: part.label,
        componentType: part.type,
        position: j,
        box: part.box,
        boxPhone: keys.phone ? (part.boxPhone ?? null) : null,
        builtWith: part.builtWith?.tag ?? null,
        builtWithName: part.builtWith?.name ?? null,
        builtWithUrl: part.builtWith?.url ?? null,
        builtWithNote: part.builtWith?.note ?? null,
        notes: part.notes,
        matches: part.matches,
        status: part.status,
      });
    }
  }
  return {
    sites: [
      {
        slug: site.slug,
        name: site.name,
        url: site.url,
        category: site.category,
        summary: site.summary,
        ossAlternativeTo: site.ossAlternativeTo,
        captureMethod: site.captureMethod,
        builtWith: site.builtWith,
        position: site.position,
        archived: site.archived,
      },
    ],
    screens,
    parts,
  };
}

export async function buildAll(sites: readonly Site[], outDir = DIST_DIR): Promise<Rows> {
  fs.rmSync(outDir, { recursive: true, force: true });
  const files: Files = {
    put(key, data) {
      const file = path.join(outDir, key);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, data);
    },
  };
  const rows: Rows = { generatedAt: new Date().toISOString(), sites: [], screens: [], parts: [] };
  for (const site of sites) {
    const built = await buildSite(site, files);
    rows.sites.push(...built.sites);
    rows.screens.push(...built.screens);
    rows.parts.push(...built.parts);
  }
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "rows.json"), `${JSON.stringify(rows, null, 2)}\n`);
  return rows;
}

if (import.meta.main) {
  try {
    const rows = await buildAll(loadSites(undefined, onlyList(process.argv)));
    const bytes = fs
      .readdirSync(path.join(DIST_DIR, "sites"), { recursive: true })
      .map((f) => path.join(DIST_DIR, "sites", String(f)))
      .filter((f) => fs.statSync(f).isFile())
      .reduce((n, f) => n + fs.statSync(f).size, 0);
    console.log(
      `[build] ${rows.sites.length} sites, ${rows.screens.length} screens, ${rows.parts.length} parts, ${(bytes / 1024 / 1024).toFixed(1)} MB of images → ${DIST_DIR}`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
