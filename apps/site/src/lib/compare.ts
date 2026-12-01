import fs from "node:fs";
import path from "node:path";
import { ADAPTER_LABEL, library, licenceLabel, logoUrl, type Preview } from "./catalog";
import type { CompareEntry } from "./compare-types";
import { plural } from "./compare-types";

export function toEntry(p: Preview): CompareEntry {
  const lib = library(p.lib);
  return {
    id: p.id,
    lib: p.lib,
    item: p.item,
    title: p.title,
    library: p.credit.library,
    libraryUrl: `/libraries/${p.lib}`,
    componentUrl: `/c/${p.id}`,
    homepage: p.credit.sourceUrl,
    author: p.credit.author,
    licence: lib ? licenceLabel(lib) : p.credit.licence,
    adapter: p.adapter,
    adapterLabel: ADAPTER_LABEL[p.adapter],
    facts: p.facts,
    sizeKB: p.size?.incrementalGzipKB ?? p.size?.totalGzipKB ?? null,
    install: p.install,
    path: p.path,
    sourceFile: p.sourceFile,
    thumbs: p.thumbs,
    height: p.height,
    featured: lib?.featured ?? false,
    autoOpen: p.autoOpen,
    tone: p.tone,
    logo: logoUrl(p.lib),
  };
}

const count = <T,>(items: T[], key: (x: T) => string[]) => {
  const m = new Map<string, number>();
  for (const it of items) for (const k of new Set(key(it))) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};

/** "About this comparison": short factual lines derived from the measured data, no opinions. */
export function aboutLines(entries: CompareEntry[], label: string): string[] {
  const n = entries.length;
  const lines: string[] = [];
  const adapters = count(entries, (e) => [e.adapterLabel]);
  lines.push(`${plural(n, `${label.toLowerCase()}`)} from ${plural(new Set(entries.map((e) => e.lib)).size, "library")}, each rendered from its own source in its own default styling${adapters.length > 1 ? ` (${adapters.map(([a, c]) => `${c} ${a}`).join(", ")})` : ""}.`);
  const prims = count(entries, (e) => e.facts.primitives);
  const none = entries.filter((e) => !e.facts.primitives.length).length;
  if (prims.length) lines.push(`${prims.map(([p, c]) => `${c} of ${n} build on ${p}`).join("; ")}${none ? `; ${none} use no headless primitive` : ""}.`);
  const engines = count(entries, (e) => e.facts.engines);
  if (engines.length) lines.push(`Most used engines: ${engines.slice(0, 3).map(([p, c]) => `${p} (${c})`).join(", ")}.`);
  const files = entries.map((e) => e.facts.filesAdded).filter((x) => x > 0);
  const pkgs = entries.map((e) => e.facts.packages.length);
  if (files.length) lines.push(`Files added range from ${Math.min(...files)} to ${Math.max(...files)}; extra npm packages from ${Math.min(...pkgs)} to ${Math.max(...pkgs)}.`);
  const sizes = entries.map((e) => e.sizeKB).filter((x): x is number => Boolean(x)).sort((a, b) => a - b);
  if (sizes.length > 2) lines.push(`Preview payload (gzipped, beyond shared vendor code) runs from ${sizes[0]} KB to ${sizes.at(-1)} KB, median ${sizes[Math.floor(sizes.length / 2)]} KB.`);
  const taller = entries.filter((e) => e.height.phone > e.height.desktop * 1.3).length;
  if (taller) lines.push(`${taller} of ${n} grow noticeably taller at phone width (390px).`);
  return lines;
}

// ---- Compare explorer: which thumbnails represent a type ----

// Card thumbnails live next to the manifest; their byte size is a cheap proxy for how much a
// thumbnail shows (a lone "Add" button compresses to under 1 KB, a filled table to 10 KB+).
function previewsDist(start = process.cwd()): string {
  let dir = start;
  while (!fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) {
    const up = path.dirname(dir);
    if (up === dir) return path.join(start, "apps/previews/dist");
    dir = up;
  }
  return path.join(dir, "apps/previews/dist");
}
const DIST = previewsDist();
const cardBytes = (rel: string) => {
  const file = path.join(DIST, rel);
  return fs.existsSync(file) ? fs.statSync(file).size : 0;
};

/** Relative luminance of a CSS hex/rgb colour, 0 (black) to 1 (white); unknown counts as light. */
function luminance(colour: string | undefined): number {
  if (!colour) return 1;
  const hex = colour.match(/^#([0-9a-f]{6})$/i)?.[1];
  const rgb = hex ? [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) : colour.match(/\d+(\.\d+)?/g)?.slice(0, 3).map(Number);
  if (!rgb || rgb.length < 3) return 1;
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export interface TypeFrame { src: string; tone: string; library: string }
export interface TypeCard { frames: TypeFrame[]; marks: { name: string; logo: string | null }[] }

/** The thumbnails and library marks that stand for one compare set on the explorer. Frames are the
 *  richest light-mode cards that exist, one per library, keeping the set's own order among equals. */
export function typeCard(entries: Preview[], frames = 4): TypeCard {
  const scored = entries
    .map((p, i) => ({ p, i, bytes: cardBytes(p.cards.light), light: luminance(p.tone?.light) > 0.6 }))
    .filter((x) => x.bytes > 0);
  const rich = scored.filter((x) => x.light && x.bytes >= 1800);
  const pool = (rich.length >= 2 ? rich : scored).sort((a, b) => b.bytes - a.bytes);
  const seen = new Set<string>();
  const picked = pool.filter((x) => !seen.has(x.p.lib) && seen.add(x.p.lib)).slice(0, frames).sort((a, b) => a.i - b.i);
  return {
    frames: picked.map(({ p }) => ({ src: p.cards.light, tone: p.tone?.light ?? "", library: p.credit.library })),
    marks: [...new Map(entries.map((p) => [p.lib, { name: p.credit.library, logo: logoUrl(p.lib) }])).values()],
  };
}
