// Build-time data access. Everything the site shows comes from generated JSON:
//   packages/registry/data/*.json     (Part 02: libraries, taxonomy, compare sets)
//   apps/previews/dist/manifest.json  (Part 03: passing previews with facts and credit)
// Reads are memoised; pages call these helpers instead of touching files.
import fs from "node:fs";
import path from "node:path";
import { PREVIEW_ORIGIN } from "../../../../site.config.ts";

// Bundled build code runs from apps/site/dist, so find the workspace root by walking up from cwd.
function findRoot(start = process.cwd()): string {
  let dir = start;
  while (!fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) {
    const up = path.dirname(dir);
    if (up === dir) throw new Error("workspace root not found from " + start);
    dir = up;
  }
  return dir;
}
const ROOT = findRoot();
const DATA = path.join(ROOT, "packages/registry/data");
const MANIFEST = path.join(ROOT, "apps/previews/dist/manifest.json");

export type Adapter = "registry" | "npm" | "html" | "source" | "index-only";

export interface Library {
  slug: string;
  name: string;
  namespace: string | null;
  homepage: string;
  description: string;
  adapter: Adapter;
  framework: string;
  featured: boolean;
  curated: boolean;
  licence: string;
  licenceName?: string;
  licenceClass: "osi" | "allowlisted" | "not-stated" | "other";
  licenceEvidence?: string | null;
  licenceChecked?: string;
  previewable: boolean;
  pricing: string;
  author?: string;
  repo?: string | null;
  github?: { repo: string; stars: number; pushedAt: string; archived: boolean; owner: string };
  health: { status: string; score: number | null };
  ranking: { score: number; itemCount: number };
  itemCount?: number;
  types?: Record<string, number>;
  package?: string;
}

export interface Facts {
  primitives: string[];
  engines: string[];
  packages: string[];
  versions: Record<string, string>;
  filesAdded: number;
}

export interface Preview {
  id: string; // "<lib>/<item>"
  lib: string;
  item: string;
  title: string;
  description: string | null;
  componentType: string;
  role: string;
  adapter: Adapter;
  path: string;
  thumbs: { light: string; dark: string; phone: string };
  /** Content-cropped 16:10 thumbnails for cards (apps/previews/pipeline/cards.mjs). */
  cards: { light: string; dark: string };
  height: { desktop: number; phone: number };
  facts: Facts;
  size?: { totalGzipKB: number; incrementalGzipKB: number };
  install: string;
  sourceFile: string;
  credit: Credit;
}

export interface Credit {
  library: string;
  author: string | null;
  licence: string;
  sourceUrl: string | null;
  repo: string | null;
}

export interface TypeInfo {
  type: string;
  label: string;
  libraryCount: number;
  itemCount: number;
}

export interface CompareSet {
  type: string;
  label: string;
  entries: string[]; // preview ids, in display order
  adapters: Adapter[];
  libraryCount: number;
}

const memo = new Map<string, unknown>();
function cached<T>(key: string, load: () => T): T {
  if (!memo.has(key)) memo.set(key, load());
  return memo.get(key) as T;
}
const readJson = <T>(file: string, fallback: T): T => (fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as T) : fallback);

export const libraries = () => cached("libraries", () => readJson<Library[]>(path.join(DATA, "libraries.json"), []));
export const library = (slug: string) => cached("libraryIndex", () => new Map(libraries().map((l) => [l.slug, l]))).get(slug);

export const typeLabel = (type: string) =>
  ({ "otp-input": "OTP input", "command-menu": "Command menu", "data-table": "Data table", "date-picker": "Date picker", "dropdown-menu": "Dropdown menu", "file-upload": "File upload", "text-effect": "Text effect" })[type] ??
  type.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export const taxonomy = () =>
  cached("taxonomy", () => {
    const raw = readJson<Record<string, { label: string; libraryCount: number; itemCount: number }>>(path.join(DATA, "taxonomy.json"), {});
    return Object.entries(raw)
      .filter(([t]) => t !== "other")
      .map(([type, v]) => ({ type, label: typeLabel(type), libraryCount: v.libraryCount, itemCount: v.itemCount }))
      .sort((a, b) => b.libraryCount - a.libraryCount) as TypeInfo[];
  });

interface ManifestLib {
  name: string;
  adapter: Adapter;
  status: string;
  credit: Credit;
  items: Record<string, Omit<Preview, "id" | "lib" | "item" | "adapter" | "credit" | "cards"> & { title: string | null }>;
}

export const previews = () =>
  cached("previews", () => {
    const manifest = readJson<{ libraries: Record<string, ManifestLib> }>(MANIFEST, { libraries: {} });
    const out: Preview[] = [];
    for (const [lib, m] of Object.entries(manifest.libraries)) {
      for (const [item, p] of Object.entries(m.items)) {
        out.push({
          ...p,
          id: `${lib}/${item}`,
          lib,
          item,
          title: p.title ?? humanize(item),
          adapter: m.adapter,
          credit: m.credit,
          cards: { light: p.thumbs.light.replace(/-light\.webp$/, "-card-light.webp"), dark: p.thumbs.dark.replace(/-dark\.webp$/, "-card-dark.webp") },
        });
      }
    }
    return out;
  });
export const preview = (id: string) => cached("previewIndex", () => new Map(previews().map((p) => [p.id, p]))).get(id);
export const previewsFor = (lib: string) => previews().filter((p) => p.lib === lib);

export const compareSets = () =>
  cached("compare", () => readJson<{ sets: CompareSet[] }>(path.join(DATA, "compare.json"), { sets: [] }).sets.filter((s) => s.entries.every((id) => preview(id))));
export const compareSet = (type: string) => compareSets().find((s) => s.type === type);

export function humanize(name: string) {
  return name
    .replace(/-(demo|example)(-\d+)?$/, "")
    .replace(/-/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());
}

/** Absolute URL of a preview page or thumbnail on the separate preview origin. */
export const previewUrl = (rel: string, params: Record<string, string> = {}) => {
  const url = new URL(rel, PREVIEW_ORIGIN + "/");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
};

export const ADAPTER_LABEL: Record<Adapter, string> = {
  registry: "shadcn registry",
  npm: "npm package",
  html: "HTML/CSS",
  source: "Source",
  "index-only": "Listed",
};

export const licenceLabel = (l: Pick<Library, "licence" | "licenceName" | "licenceClass">) =>
  l.licenceClass === "not-stated" ? "Licence not stated" : (l.licenceName ?? l.licence);

/** "1.2K" style counts for chips and stats. */
export const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1).replace(/\.0$/, "")}K` : String(n));

export function domainOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
