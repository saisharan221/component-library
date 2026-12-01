/**
 * Pure normalisation helpers for the registry ingest (no network, no DB) so they can be unit-tested.
 */
import type { Adapter, LicenceClass } from "@cc/core/types";
import type { NewItem, NewLibrary } from "@cc/db";
import { type ComponentType, classifyRole, classifyType, type ItemRole } from "./lib/taxonomy.ts";

// ---------------------------------------------------------------------------------------------
// Seed-list shapes (data/*.json)

export type SeedAdapter = Adapter | "registry-probe";

export interface CuratedEntry {
  name: string;
  homepage: string;
  namespace?: string;
  adapter: SeedAdapter;
  featured?: boolean;
  framework?: string;
  package?: string;
  repo?: string;
  note?: string;
  x?: string;
  registryUrl?: string;
  description?: string;
  /** True for entries that came from expansion.json. */
  expansion?: boolean;
}

export interface CuratedFile {
  libraries: CuratedEntry[];
}

export interface ExpansionFile {
  libraries: Array<CuratedEntry & { evidence?: unknown }>;
}

export interface KnownFile {
  repos: Record<string, string>;
  licences: Record<string, { licence: string; evidence?: string }>;
  licenceAllowlist: Record<string, { licence: string; reason: string; evidence?: string }>;
  pricing: Record<string, string>;
}

/** One entry of https://ui.shadcn.com/r/registries.json */
export interface IndexEntry {
  name: string;
  homepage: string;
  url: string;
  description?: string;
  health?: { status?: string; score?: number | null; hidden?: boolean; checkedAt?: string | null };
  ranking?: { score?: number; itemCount?: number };
}

/** One item from a registry's `registry.json` / `index.json`. */
export interface RawRegistryItem {
  name?: unknown;
  type?: unknown;
  title?: unknown;
  description?: unknown;
  dependencies?: unknown;
  registryDependencies?: unknown;
  categories?: unknown;
  files?: unknown;
}

// ---------------------------------------------------------------------------------------------
// Working records

export type WorkingAdapter = Adapter | "pending-source";

export interface ItemRecord {
  name: string;
  type: string | null;
  title: string | null;
  description: string | null;
  dependencies: string[];
  registryDependencies: string[];
  categories: string[];
  fileCount: number;
  licenceFile: boolean;
  role: ItemRole;
  componentType: ComponentType;
}

export interface LibraryRecord {
  slug: string;
  name: string;
  namespace: string | null;
  homepage: string;
  description: string;
  urlTemplate: string | null;
  indexUrl?: string;
  style?: string;
  adapter: WorkingAdapter;
  framework: string;
  featured: boolean;
  curated: boolean;
  source: "shadcn-index" | "curated";
  health: { status: string; score: number | null; hidden: boolean; checkedAt: string | null };
  indexRanking: { score: number; itemCount: number };
  package?: string;
  repo?: string | null;
  note?: string;
  expansion?: boolean;
  github?: {
    repo: string;
    stars: number | null;
    pushedAt: string | null;
    archived: boolean;
    owner: string | null;
  };
  licence?: string;
  licenceName?: string;
  licenceClass?: LicenceClass;
  licenceEvidence?: string | null;
  previewable?: boolean;
  pricing?: string;
  author?: string | null;
  itemCount?: number;
  ingest?: { status: "ok" | "failed"; reason?: string; indexUrl?: string; itemCount?: number };
}

// ---------------------------------------------------------------------------------------------
// Basic helpers

export const slugify = (s: string) =>
  String(s)
    .toLowerCase()
    .replace(/^@/, "")
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function hostOf(url: string | null | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * `--only` matching: an entry matches if any of its slug, slugified name, or namespace
 * (with or without `@`) is in the set. So `shadcn`, `shadcn-ui`, and `@shadcn` all select shadcn/ui.
 */
export function matchesOnly(
  only: ReadonlySet<string> | undefined,
  entry: { slug?: string; name: string; namespace?: string | null },
): boolean {
  if (!only) return true;
  const keys = [
    entry.slug,
    slugify(entry.name),
    entry.namespace,
    entry.namespace?.replace(/^@/, ""),
  ]
    .filter((k): k is string => Boolean(k))
    .map((k) => k.toLowerCase());
  return keys.some((k) => only.has(k));
}

const asStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

const asNullableString = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value : null;

/** Normalise raw registry items: drop nameless entries, dedupe by name, classify role + type. */
export function normalizeItems(raw: readonly unknown[]): ItemRecord[] {
  const seen = new Set<string>();
  const out: ItemRecord[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const it = entry as RawRegistryItem;
    if (it.name === undefined || it.name === null || it.name === "") continue;
    const name = String(it.name);
    if (seen.has(name)) continue;
    seen.add(name);
    const files = Array.isArray(it.files) ? it.files : [];
    const base = {
      name,
      type: asNullableString(it.type),
      title: asNullableString(it.title),
      description: it.description ? String(it.description).slice(0, 400) : null,
      dependencies: asStringArray(it.dependencies),
      registryDependencies: asStringArray(it.registryDependencies),
      categories: asStringArray(it.categories),
      fileCount: files.length,
      licenceFile: files.some((f) =>
        /LICEN[CS]E/i.test(
          typeof f === "string" ? f : String((f as { path?: unknown } | null)?.path ?? ""),
        ),
      ),
    };
    const role = classifyRole(base);
    out.push({ ...base, role, componentType: role === "style" ? "other" : classifyType(base) });
  }
  return out;
}

/** Registry index URL candidates for a library's `{name}` (and optional `{style}`) template. */
export function registryIndexCandidates(lib: {
  urlTemplate: string | null;
  indexUrl?: string;
}): string[] {
  const tpl = lib.urlTemplate;
  if (!tpl) return lib.indexUrl ? [lib.indexUrl] : [];
  const out: string[] = [];
  if (lib.indexUrl) out.push(lib.indexUrl);
  if (tpl.includes("{style}")) {
    for (const style of ["new-york-v4", "new-york", "default", "base-nova", "radix-nova"]) {
      const styled = tpl.replace("{style}", style);
      out.push(styled.replace("{name}", "registry"), styled.replace("{name}", "index"));
    }
  } else {
    out.push(tpl.replace("{name}", "registry"), tpl.replace("{name}", "index"));
  }
  return [...new Set(out)];
}

/** Registries the ingest indexes: registry adapter, not unavailable/hidden — unless featured. */
export function isIngestable(lib: LibraryRecord): boolean {
  if (lib.adapter !== "registry") return false;
  if (lib.featured) return true;
  return lib.health.status !== "unavailable" && !lib.health.hidden;
}

export function guessPricing(lib: {
  description?: string | null;
  note?: string | null;
  adapter: string;
  licenceClass?: LicenceClass;
}): string {
  const text = `${lib.description ?? ""} ${lib.note ?? ""}`.toLowerCase();
  if (/\b(paid|premium|pro plan|all-access|lifetime|purchase)\b/.test(text)) return "freemium";
  if (lib.adapter === "registry" || lib.licenceClass === "osi") return "free";
  return "unknown";
}

export function isPreviewable(lib: {
  licenceClass: LicenceClass;
  framework: string;
  adapter: string;
}): boolean {
  const permitted = lib.licenceClass === "osi" || lib.licenceClass === "allowlisted";
  return (
    (permitted && lib.framework === "react") ||
    (lib.licenceClass === "osi" && lib.adapter === "html")
  );
}

/**
 * Ranking score (higher = shown earlier). Combines:
 *   - shadcn index ranking (0–100) × 0.5      → up to 50
 *   - GitHub stars, 8 × log10(1 + stars)      → ~40 at 100k stars
 *   - item count, 3 × log10(1 + items)        → ~9 at 1k items
 *   - recency: +10 if pushed within 90 days, +5 within a year
 *   - archived repos: −25
 * Clamped at 0, rounded to 2 decimals. Deterministic for a given `now`.
 */
export function computeRankingScore(input: {
  indexScore?: number | null;
  stars?: number | null;
  itemCount?: number | null;
  pushedAt?: string | Date | null;
  archived?: boolean;
  now?: Date;
}): number {
  const now = input.now ?? new Date();
  let score = 0.5 * Math.max(0, Math.min(100, input.indexScore ?? 0));
  score += 8 * Math.log10(1 + Math.max(0, input.stars ?? 0));
  score += 3 * Math.log10(1 + Math.max(0, input.itemCount ?? 0));
  if (input.pushedAt) {
    const pushed = new Date(input.pushedAt).getTime();
    if (Number.isFinite(pushed)) {
      const days = (now.getTime() - pushed) / 86_400_000;
      if (days <= 90) score += 10;
      else if (days <= 365) score += 5;
    }
  }
  if (input.archived) score -= 25;
  return Math.round(Math.max(0, score) * 100) / 100;
}

/** `pending-source` is resolved after the GitHub lookup; anything left over is index-only. */
export function finalAdapter(adapter: WorkingAdapter): Adapter {
  return adapter === "pending-source" ? "index-only" : adapter;
}

export function installCommand(
  lib: Pick<LibraryRecord, "slug" | "namespace" | "urlTemplate" | "style" | "adapter" | "package">,
  itemName: string,
): string | null {
  if (lib.adapter === "npm" && lib.package) return `npm install ${lib.package}`;
  if (lib.adapter !== "registry") return null;
  if (lib.slug === "shadcn") return `npx shadcn@latest add ${itemName}`;
  if (lib.namespace) return `npx shadcn@latest add ${lib.namespace}/${itemName}`;
  if (lib.urlTemplate) {
    const url = lib.urlTemplate
      .replace("{style}", lib.style ?? "new-york-v4")
      .replace("{name}", itemName);
    return `npx shadcn@latest add ${url}`;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// DB row mapping

export function toLibraryRow(lib: LibraryRecord, now = new Date()): NewLibrary {
  const licenceClass = lib.licenceClass ?? "not-stated";
  const pushedAt = lib.github?.pushedAt ? new Date(lib.github.pushedAt) : null;
  return {
    slug: lib.slug,
    name: lib.name,
    namespace: lib.namespace,
    homepage: lib.homepage || null,
    description: lib.description || null,
    adapter: finalAdapter(lib.adapter),
    framework: lib.framework,
    featured: lib.featured,
    curated: lib.curated,
    licence: lib.licence ?? "unknown",
    licenceName: lib.licenceName ?? lib.licence ?? null,
    licenceClass,
    previewable: lib.previewable ?? false,
    pricing: lib.pricing ?? null,
    author: lib.author ?? null,
    repo: lib.github?.repo ?? lib.repo ?? null,
    stars: lib.github?.stars ?? null,
    pushedAt: pushedAt && Number.isFinite(pushedAt.getTime()) ? pushedAt : null,
    archived: lib.github?.archived ?? false,
    rankingScore: computeRankingScore({
      indexScore: lib.indexRanking.score,
      stars: lib.github?.stars,
      itemCount: lib.itemCount ?? lib.indexRanking.itemCount,
      pushedAt: lib.github?.pushedAt,
      archived: lib.github?.archived,
      now,
    }),
    itemCount: lib.itemCount ?? 0,
  };
}

export function toItemRows(lib: LibraryRecord, items: readonly ItemRecord[]): NewItem[] {
  const rows = new Map<string, NewItem>();
  for (const it of items) {
    const id = `${lib.slug}/${it.name}`;
    if (rows.has(id)) continue;
    rows.set(id, {
      id,
      librarySlug: lib.slug,
      name: it.name,
      title: it.title,
      description: it.description,
      componentType: it.componentType,
      role: it.role,
      installCmd: installCommand(lib, it.name),
      dependencies: it.dependencies,
      fileCount: it.fileCount,
    });
  }
  return [...rows.values()];
}

// ---------------------------------------------------------------------------------------------
// Repo discovery from homepage HTML

const SKIP_REPOS =
  /^(shadcn-ui\/ui|vercel\/|withastro\/|facebook\/react|tailwindlabs\/tailwindcss$|radix-ui\/primitives|shadcn\/|sponsors\/|orgs\/|features\/|topics\/|login|apps\/|marketplace|about|pricing|settings)/i;

/** GitHub `owner/repo` candidates linked from a homepage, best match for the slug first. */
export function repoCandidates(html: string, slug: string): string[] {
  const found = [...html.matchAll(/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/g)]
    .map((m) => `${m[1]}/${String(m[2]).replace(/\.git$/, "")}`)
    .filter((r) => !SKIP_REPOS.test(r) && !/\.(png|svg|jpg|js|css)$/.test(r));
  const unique = [...new Set(found)];
  const first = unique[0];
  const bits = slug.split("-").filter((b) => b.length > 2 && b !== "ui");
  const score = (r: string) =>
    bits.reduce((s, bit) => s + (r.toLowerCase().includes(bit) ? 2 : 0), 0) + (r === first ? 1 : 0);
  // Prefer a repo whose name resembles the library; stable sort keeps page order on ties.
  return [...unique].sort((a, b) => score(b) - score(a)).slice(0, 3);
}
