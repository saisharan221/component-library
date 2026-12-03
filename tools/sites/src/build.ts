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
import { boxToPixels, type PartBox, type PartCrop, type ScreenVariant } from "@cc/core/sites";
import type { NewSite, NewSitePart, NewSiteScreen } from "@cc/db";
import sharp, { type Sharp } from "sharp";
import { imageFile, loadSites, logoFile, type Site } from "./content.ts";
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

/** Widest crop stored; cards and the inspector show crops at up to ~600 CSS px (2× density). */
export const CROP_MAX_WIDTH = 1400;

/** The part plus a thin margin of its own background. */
export function cropRect(box: PartBox, width: number, height: number) {
  const rect = boxToPixels(box, width, height);
  // A hint of the surface it sits on, not its neighbours (fragments of nearby UI read as broken).
  const margin = 10;
  const left = Math.max(0, rect.left - margin);
  const top = Math.max(0, rect.top - margin);
  return {
    left,
    top,
    width: Math.min(width - left, rect.width + margin * 2 + (rect.left - left - margin)),
    height: Math.min(height - top, rect.height + margin * 2 + (rect.top - top - margin)),
  };
}

/** The most common colour on the crop's outer edge (by coarse bucket), as #rrggbb. */
export async function edgeTone(image: Sharp): Promise<string> {
  const { data, info } = await image
    .clone()
    .resize(48, 48, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const counts = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (x > 1 && y > 1 && x < info.width - 2 && y < info.height - 2) continue;
      const i = (y * info.width + x) * 3;
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const bucket = counts.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
      bucket.n++;
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
      counts.set(key, bucket);
    }
  }
  const best = [...counts.values()].sort((a, b) => b.n - a.n)[0];
  if (!best) return "#808080";
  const hex = (v: number) =>
    Math.round(v / best.n)
      .toString(16)
      .padStart(2, "0");
  return `#${hex(best.r)}${hex(best.g)}${hex(best.b)}`;
}

async function cropOne(file: Buffer, box: PartBox) {
  const meta = await sharp(file).metadata();
  const rect = cropRect(box, meta.width ?? 1, meta.height ?? 1);
  const cut = sharp(file).extract(rect);
  const data = await cut
    .clone()
    .resize({ width: CROP_MAX_WIDTH, withoutEnlargement: true })
    .webp({ quality: 80, effort: 6 })
    .toBuffer();
  const out = await sharp(data).metadata();
  return {
    data,
    width: out.width ?? rect.width,
    height: out.height ?? rect.height,
    tone: await edgeTone(cut),
  };
}

interface Files {
  /** R2 key → bytes. */
  put(key: string, data: Buffer): void;
}

/**
 * Whether a transparent icon is a dark or a light mark (by its visible pixels), so the page can
 * give it a tile only where it would vanish. Opaque icons return null.
 */
export async function logoTone(png: Buffer): Promise<"dark" | "light" | null> {
  const { data, info } = await sharp(png)
    .resize(48, 48, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let transparent = 0;
  let lum = 0;
  let seen = 0;
  for (let i = 0; i < info.width * info.height; i++) {
    const a = data[i * 4 + 3] ?? 0;
    if (a < 200) transparent++;
    if (a < 128) continue;
    const r = data[i * 4] ?? 0;
    const g = data[i * 4 + 1] ?? 0;
    const b = data[i * 4 + 2] ?? 0;
    lum += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    seen++;
  }
  if (transparent < info.width * info.height * 0.05 || !seen) return null;
  const mean = lum / seen;
  return mean < 0.3 ? "dark" : mean > 0.8 ? "light" : null;
}

/** Mean relative luminance of an image, 0–1 (sampled small). */
export async function meanLuminance(image: Buffer): Promise<number> {
  const { data, info } = await sharp(image)
    .resize(96, 60, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let sum = 0;
  const n = info.width * info.height;
  for (let i = 0; i < n; i++) {
    sum +=
      (0.2126 * (data[i * 3] ?? 0) +
        0.7152 * (data[i * 3 + 1] ?? 0) +
        0.0722 * (data[i * 3 + 2] ?? 0)) /
      255;
  }
  return n ? sum / n : 1;
}

/**
 * Themes a screen is shown in, measured: the "light" capture of a dark-only product is dark, and
 * a dark variant adds "dark".
 */
export async function screenThemes(light: Buffer, hasDark: boolean): Promise<("light" | "dark")[]> {
  const base = (await meanLuminance(light)) < 0.4 ? "dark" : "light";
  return hasDark && base === "light" ? ["light", "dark"] : [base];
}

export async function buildSite(
  site: Site,
  files: Files,
  contentDir = CONTENT_DIR,
): Promise<Omit<Rows, "generatedAt">> {
  let logo: { key: string; tone: "dark" | "light" | null } | null = null;
  const logoPath = logoFile(site.slug, contentDir);
  if (fs.existsSync(logoPath)) {
    const data = fs.readFileSync(logoPath);
    const key = `sites/${site.slug}/logo-${shortHash(data)}.png`;
    files.put(key, data);
    logo = { key, tone: await logoTone(data) };
  }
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
    const light = fs.readFileSync(imageFile(site.slug, screen.slug, "light", contentDir));
    const dark = keys.dark
      ? fs.readFileSync(imageFile(site.slug, screen.slug, "dark", contentDir))
      : null;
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
      patterns: screen.patterns,
      mode: screen.mode ?? null,
      density: screen.density ?? null,
      themes: await screenThemes(light, Boolean(keys.dark)),
      why: screen.why,
      specs: screen.specs ?? null,
      referenceStatus: screen.reference,
    });
    for (const [j, part] of screen.parts.entries()) {
      if (!part.box) continue;
      let crop: PartCrop | null = null;
      if (part.status !== "hidden") {
        const l = await cropOne(light, part.box);
        const lightKey = imageKey(
          site.slug,
          screen.slug,
          `${part.slug}-crop-light`,
          shortHash(l.data),
        );
        files.put(lightKey, l.data);
        let darkKey: string | null = null;
        let darkTone: string | null = null;
        if (dark) {
          const d = await cropOne(dark, part.box);
          darkKey = imageKey(site.slug, screen.slug, `${part.slug}-crop-dark`, shortHash(d.data));
          files.put(darkKey, d.data);
          darkTone = d.tone;
        }
        crop = {
          light: lightKey,
          dark: darkKey,
          width: l.width,
          height: l.height,
          tone: { light: l.tone, dark: darkTone },
        };
      }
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
        crop,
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
        hero: site.hero ? `${site.slug}/${site.hero}` : null,
        logo: logo ? { key: logo.key, tone: logo.tone } : null,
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
