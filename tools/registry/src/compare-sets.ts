/**
 * Pure compare-set selection (no DB). For every component type with previews from at least
 * `MIN_LIBRARIES` libraries, pick one entry per library (its most canonical demo), up to
 * `MAX_ENTRIES`, reserving slots so npm/HTML/source entries are not crowded out by registries.
 * Order: featured first, then ranking score, then name. No editorial ranking.
 */
import { isCompareExcluded } from "@cc/core";
import type { Adapter } from "@cc/core/types";
import { TYPE_LABELS, TYPES } from "./lib/taxonomy.ts";

export const MIN_LIBRARIES = 4;
export const MAX_ENTRIES = 16;
export const RESERVED_PER_ADAPTER = 3;
const RESERVED_ADAPTERS: readonly Adapter[] = ["npm", "html", "source"];

export interface PreviewCandidate {
  id: string;
  librarySlug: string;
  itemName: string;
  componentType: string;
  role: string | null;
  adapter: Adapter;
}

export interface LibraryRank {
  slug: string;
  name: string;
  featured: boolean;
  rankingScore: number;
}

export interface CompareSetResult {
  type: string;
  label: string;
  entryIds: string[];
  adapters: Adapter[];
  libraryCount: number;
  /** Libraries with at least one preview of this type (≥ libraryCount). */
  available: number;
}

/** Lower is more canonical: demos first, then `<type>-demo` / `<type>`, then `*-demo`, then shorter. */
export function canonicalScore(item: { itemName: string; role: string | null }, type: string) {
  const name = item.itemName;
  const roleScore = item.role === "demo" ? 0 : 10;
  const nameScore = name === `${type}-demo` || name === type ? 0 : name.endsWith("-demo") ? 1 : 2;
  return roleScore + nameScore + name.length / 100;
}

interface Entry {
  id: string;
  adapter: Adapter;
  lib: LibraryRank;
}

const byRank = (a: Entry, b: Entry) =>
  Number(b.lib.featured) - Number(a.lib.featured) ||
  b.lib.rankingScore - a.lib.rankingScore ||
  a.lib.name.localeCompare(b.lib.name);

export function buildCompareSets(
  previews: readonly PreviewCandidate[],
  libraries: ReadonlyMap<string, LibraryRank>,
  options: { minLibraries?: number; maxEntries?: number; reservedPerAdapter?: number } = {},
): CompareSetResult[] {
  const minLibraries = options.minLibraries ?? MIN_LIBRARIES;
  const maxEntries = options.maxEntries ?? MAX_ENTRIES;
  const reserved = options.reservedPerAdapter ?? RESERVED_PER_ADAPTER;

  // type → library → candidates
  const grouped = new Map<string, Map<string, PreviewCandidate[]>>();
  for (const p of previews) {
    if (isCompareExcluded({ name: p.itemName }, p.componentType, p.librarySlug)) continue;
    let byLib = grouped.get(p.componentType);
    if (!byLib) {
      byLib = new Map();
      grouped.set(p.componentType, byLib);
    }
    const list = byLib.get(p.librarySlug);
    if (list) list.push(p);
    else byLib.set(p.librarySlug, [p]);
  }

  const sets: CompareSetResult[] = [];
  for (const type of TYPES) {
    const byLib = grouped.get(type);
    if (!byLib) continue;
    const perLib: Entry[] = [];
    for (const [slug, candidates] of byLib) {
      const best = [...candidates].sort(
        (a, b) =>
          canonicalScore(a, type) - canonicalScore(b, type) || a.itemName.localeCompare(b.itemName),
      )[0];
      if (!best) continue;
      const lib = libraries.get(slug) ?? { slug, name: slug, featured: false, rankingScore: 0 };
      perLib.push({ id: best.id, adapter: best.adapter, lib });
    }
    if (perLib.length < minLibraries) continue;
    perLib.sort(byRank);

    const chosen = new Set<Entry>();
    for (const adapter of RESERVED_ADAPTERS) {
      for (const e of perLib.filter((x) => x.adapter === adapter).slice(0, reserved)) {
        if (chosen.size < maxEntries) chosen.add(e);
      }
    }
    for (const e of perLib) if (chosen.size < maxEntries) chosen.add(e);
    const entries = perLib.filter((e) => chosen.has(e));

    sets.push({
      type,
      label: TYPE_LABELS[type],
      entryIds: entries.map((e) => e.id),
      adapters: [...new Set(entries.map((e) => e.adapter))],
      libraryCount: entries.length,
      available: perLib.length,
    });
  }
  return sets.sort((a, b) => b.entryIds.length - a.entryIds.length || a.type.localeCompare(b.type));
}
