/**
 * Rank live previews of the same component type by how much they look like each part.
 *
 *   bun run match -- --candidates .cache/candidates.json             rewrite matches in content/
 *   bun run match -- --candidates ... --only grafana --dry-run       print, change nothing
 *   bun run match -- --candidates ... --sheets                       also write review sheets
 *
 * Re-runnable: when new previews (or whole new types) go live, run candidates + match again and
 * parts pick them up. Thumbnails are fetched from the public preview origin and cached in
 * `.cache/thumbs/`; nothing here needs credentials.
 */
import fs from "node:fs";
import path from "node:path";
import { getPublicConfig } from "@cc/config";
import type { PartMatch, ScreenVariant } from "@cc/core/sites";
import sharp from "sharp";
import { type Candidate, readCandidates } from "./candidates.ts";
import { imageFile, loadSites, type Part, type Screen, type Site, saveSite } from "./content.ts";
import {
  cropToBuffer,
  DEFAULT_WEIGHTS,
  featuresOf,
  featuresOfFile,
  type ImageFeatures,
  similarity,
  type Weights,
} from "./image.ts";
import { CACHE_DIR, flagValue, hasFlag, onlyList } from "./paths.ts";

/** How many ranked matches are kept per part (the site shows the best three). */
export const KEEP = 6;
const THUMB_DIR = path.join(CACHE_DIR, "thumbs");

export class ThumbStore {
  private features = new Map<string, Promise<ImageFeatures | null>>();
  constructor(
    private readonly origin: string,
    private readonly dir = THUMB_DIR,
  ) {}

  file(thumb: string): string {
    return path.join(this.dir, thumb.replace(/[^a-zA-Z0-9._-]+/g, "_"));
  }

  async fetch(thumb: string): Promise<string | null> {
    const file = this.file(thumb);
    if (fs.existsSync(file)) return file;
    const url = new URL(thumb.replace(/^\/+/, ""), `${this.origin.replace(/\/+$/, "")}/`);
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`[match] ${url} returned ${res.status}`);
      return null;
    }
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    return file;
  }

  featuresOf(thumb: string | null): Promise<ImageFeatures | null> {
    if (!thumb) return Promise.resolve(null);
    let cached = this.features.get(thumb);
    if (!cached) {
      cached = this.fetch(thumb).then((file) => (file ? featuresOfFile(file) : null));
      this.features.set(thumb, cached);
    }
    return cached;
  }
}

export interface PartFeatures {
  light: ImageFeatures;
  dark: ImageFeatures | null;
}

/** Features of one part, from the light screenshot and (when captured) the dark one. */
export async function partFeatures(
  site: Site,
  screen: Screen,
  part: Part,
): Promise<PartFeatures | null> {
  if (!part.box) return null;
  const crop = async (variant: ScreenVariant) => {
    const file = imageFile(site.slug, screen.slug, variant);
    if (!screen.variants.includes(variant) || !fs.existsSync(file) || !part.box) return null;
    return featuresOf(sharp(await cropToBuffer(file, part.box)));
  };
  const light = await crop("light");
  if (!light) return null;
  return { light, dark: await crop("dark") };
}

/** Score every candidate of the part's type: light vs light thumbs, dark vs dark when both exist. */
export async function rankCandidates(
  features: PartFeatures,
  candidates: readonly Candidate[],
  thumbs: Pick<ThumbStore, "featuresOf">,
  weights: Weights = DEFAULT_WEIGHTS,
): Promise<PartMatch[]> {
  const scored: PartMatch[] = [];
  for (const c of candidates) {
    const light = await thumbs.featuresOf(c.thumbLight);
    if (!light) continue;
    const scores = [similarity(features.light, light, weights)];
    if (features.dark) {
      const dark = await thumbs.featuresOf(c.thumbDark);
      if (dark) scores.push(similarity(features.dark, dark, weights));
    }
    const score = scores.reduce((a, b) => a + b, 0) / scores.length;
    scored.push({ id: c.id, score: Math.round(score * 1000) / 1000 });
  }
  return scored.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

/** One libary per match where possible: three takes from three libraries beat three from one. */
export function diversify(ranked: readonly PartMatch[], keep = KEEP): PartMatch[] {
  const lib = (id: string) => id.split("/")[0] ?? id;
  const seen = new Set<string>();
  const first: PartMatch[] = [];
  const rest: PartMatch[] = [];
  for (const m of ranked) {
    if (seen.has(lib(m.id))) rest.push(m);
    else {
      seen.add(lib(m.id));
      first.push(m);
    }
  }
  return [...first, ...rest].slice(0, keep);
}

async function writeSheet(
  site: Site,
  screen: Screen,
  part: Part,
  matches: readonly PartMatch[],
  byId: ReadonlyMap<string, Candidate>,
  thumbs: ThumbStore,
): Promise<string> {
  const tile = 300;
  const items: { input: Buffer; left: number; top: number }[] = [];
  if (!part.box) throw new Error(`${part.slug} has no box`);
  const crop = await cropToBuffer(imageFile(site.slug, screen.slug, "light"), part.box);
  items.push({
    input: await sharp(crop)
      .resize(tile, tile, { fit: "contain", background: "#ff00ff" })
      .png()
      .toBuffer(),
    left: 0,
    top: 0,
  });
  const shown = matches.slice(0, 8);
  for (const [i, m] of shown.entries()) {
    const c = byId.get(m.id);
    const file = c?.thumbLight ? await thumbs.fetch(c.thumbLight) : null;
    if (!file) continue;
    const label = Buffer.from(
      `<svg width="${tile}" height="22"><rect width="100%" height="100%" fill="#000"/><text x="4" y="16" font-size="13" fill="#fff" font-family="sans-serif">${i + 1}. ${m.id} ${m.score}</text></svg>`,
    );
    const img = await sharp(file)
      .resize(tile, tile - 22, { fit: "contain", background: "#888" })
      .png()
      .toBuffer();
    const col = (i + 1) % 3;
    const row = Math.floor((i + 1) / 3);
    items.push({ input: img, left: col * tile, top: row * tile + 22 });
    items.push({ input: label, left: col * tile, top: row * tile });
  }
  const rows = Math.ceil((shown.length + 1) / 3);
  const out = path.join(CACHE_DIR, "sheets", `${site.slug}--${screen.slug}--${part.slug}.png`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp({
    create: { width: tile * 3, height: tile * rows, channels: 3, background: "#222" },
  })
    .composite(items)
    .png()
    .toFile(out);
  return out;
}

async function main() {
  const argv = process.argv.slice(2);
  const file = flagValue(argv, "candidates") ?? path.join(CACHE_DIR, "candidates.json");
  if (!fs.existsSync(file)) {
    throw new Error(`No candidates at ${file}. Run \`bun run candidates -- --out ${file}\` first.`);
  }
  const { candidates } = readCandidates(file);
  const origin = flagValue(argv, "origin") ?? getPublicConfig().PREVIEW_ORIGIN;
  const dryRun = hasFlag(argv, "dry-run");
  const sheets = hasFlag(argv, "sheets");
  const thumbs = new ThumbStore(origin);
  const byType = new Map<string, Candidate[]>();
  for (const c of candidates) byType.set(c.type, [...(byType.get(c.type) ?? []), c]);
  const byId = new Map(candidates.map((c) => [c.id, c]));

  for (const site of loadSites(undefined, onlyList(argv))) {
    let changed = 0;
    for (const screen of site.screens) {
      for (const part of screen.parts) {
        const pool = byType.get(part.type) ?? [];
        const features = pool.length ? await partFeatures(site, screen, part) : null;
        const ranked = features ? await rankCandidates(features, pool, thumbs) : [];
        const matches = diversify(ranked);
        const before = JSON.stringify(part.matches);
        part.matches = matches;
        if (JSON.stringify(matches) !== before) changed++;
        const top = matches
          .slice(0, 3)
          .map((m) => `${m.id} ${m.score}`)
          .join(", ");
        console.log(
          `[match] ${site.slug}/${screen.slug}/${part.slug} (${part.type}, ${pool.length} candidates): ${top || "no candidates"}`,
        );
        if (sheets && part.box && matches.length) {
          await writeSheet(site, screen, part, ranked, byId, thumbs);
        }
      }
    }
    if (!dryRun && changed) saveSite(site);
    console.log(`[match] ${site.slug}: ${changed} parts changed${dryRun ? " (dry run)" : ""}`);
  }
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
