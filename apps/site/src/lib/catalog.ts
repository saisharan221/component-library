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
  /** The preview's own background in each mode (pipeline/tones.mjs), used to paint its stage. */
  tone?: { light: string; dark: string };
  /** The registry's own title, kept for Details ("Registry name"). */
  registryTitle?: string | null;
  /** Overlay components captured open (pipeline/open-thumbs.mjs): thumbs and height show the open state. */
  autoOpen?: boolean;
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

// Emoji in registry descriptions read as noise next to our type; keep the words.
const stripEmoji = (s: string) => s.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]+/gu, "").replace(/\s{2,}/g, " ").trim();
export const libraries = () =>
  cached("libraries", () => readJson<Library[]>(path.join(DATA, "libraries.json"), []).map((l) => ({ ...l, description: stripEmoji(l.description ?? "") })));
/** Absolute path of a library's mark, if one was found at index time. */
export const logoFile = (slug: string) => {
  const file = path.join(DATA, "logos", `${slug}.png`);
  return cached(`logo:${slug}`, () => (fs.existsSync(file) ? file : null));
};
export const logoUrl = (slug: string) => (logoFile(slug) ? `/logos/${slug}.png` : null);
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
      const openFile = path.join(path.dirname(MANIFEST), lib, "open.json");
      const open: Record<string, { height: number } | null> = fs.existsSync(openFile) ? JSON.parse(fs.readFileSync(openFile, "utf8")) : {};
      const toneFile = path.join(path.dirname(MANIFEST), lib, "tones.json");
      const tones: Record<string, { light: string; dark: string }> = fs.existsSync(toneFile) ? JSON.parse(fs.readFileSync(toneFile, "utf8")) : {};
      for (const [item, raw] of Object.entries(m.items)) {
        const o = open[item];
        const swap = (rel: string, kind: string) => rel.replace(new RegExp(`-(${kind})\\.webp$`), `-open-$1.webp`);
        const p = o
          ? { ...raw, thumbs: { ...raw.thumbs, light: swap(raw.thumbs.light, "light"), dark: swap(raw.thumbs.dark, "dark") }, height: { ...raw.height, desktop: o.height } }
          : raw;
        out.push({
          ...p,
          id: `${lib}/${item}`,
          lib,
          item,
          // Registries sometimes use the slug as the title; people read words.
          title: displayTitle(p.title, item),
          registryTitle: p.title ?? null,
          tone: tones[item],
          adapter: m.adapter,
          credit: m.credit,
          cards: { light: p.thumbs.light.replace(/-light\.webp$/, "-card-light.webp"), dark: p.thumbs.dark.replace(/-dark\.webp$/, "-card-dark.webp") },
          autoOpen: Boolean(o),
        });
      }
    }
    return out;
  });
/** A page title that is unique across all component pages: "Title by Library", then add the type,
 *  then a short tail of the item name, only where needed. */
export const uniqueTitle = (p: Preview) =>
  cached("uniqueTitles", () => {
    const base = (x: Preview) => `${x.title} by ${x.credit.library}`;
    const typed = (x: Preview) => `${x.title} (${typeLabel(x.componentType)}) by ${x.credit.library}`;
    const tail = (x: Preview) => x.item.split(/[_]/).pop()!.replace(/-/g, " ");
    const count = (fn: (x: Preview) => string) => {
      const m = new Map<string, number>();
      for (const x of previews()) m.set(fn(x), (m.get(fn(x)) ?? 0) + 1);
      return m;
    };
    const b = count(base);
    const t = count(typed);
    const raw = previews().map((x) => [x.id, b.get(base(x))! === 1 ? base(x) : t.get(typed(x))! === 1 ? typed(x) : `${x.title} ${tail(x)} by ${x.credit.library}`] as const);
    // Titles are capped at 60 characters, which can make long names collide again: number those.
    const capped = raw.map(([id, title]) => [id, title.length > 60 ? title.slice(0, 55).replace(/\s+\S*$/, "") + "…" : title] as const);
    const seen = new Map<string, number>();
    return new Map(
      capped.map(([id, title]) => {
        const n = (seen.get(title) ?? 0) + 1;
        seen.set(title, n);
        return [id, n === 1 ? title : `${title} ${n}`];
      }),
    );
  }).get(p.id)!;
export const preview = (id: string) => cached("previewIndex", () => new Map(previews().map((p) => [p.id, p]))).get(id);
export const previewsFor = (lib: string) => previews().filter((p) => p.lib === lib);

export const compareSets = () =>
  cached("compare", () => readJson<{ sets: CompareSet[] }>(path.join(DATA, "compare.json"), { sets: [] }).sets.filter((s) => s.entries.every((id) => preview(id))));
export const compareSet = (type: string) => compareSets().find((s) => s.type === type);

// Type words registries glue together ("DatePicker", "DataTable"); only these are split, so brand
// names like "TanStack" or "HextaUI" stay intact.
const GLUED = new Map(
  ["date picker", "data table", "date range picker", "dropdown menu", "command menu", "file upload", "otp input", "time picker", "color picker", "range slider", "date input", "text effect", "input otp", "multi select", "context menu", "hover card", "toggle group", "radio group", "scroll area", "nav bar", "side bar"].map((w) => [w.replace(/ /g, ""), w]),
);

/** A readable display name from a registry title or item slug: "DatePicker 1" → "Date picker",
 *  "P date picker 1" → "Date picker", "date-picker-demo" → "Date picker". */
export function displayTitle(raw: string | null | undefined, item: string) {
  let t = raw && !/^[a-z0-9]+([-_][a-z0-9]+)+$/.test(raw) ? raw : humanize(item);
  t = t.replace(/[A-Za-z]+/g, (w) => GLUED.get(w.toLowerCase()) ?? w);
  t = t
    .replace(/^[B-Z]\s+(?=[a-z])/, "") // stray single-letter prefixes ("P date picker")
    .replace(/[\s_-]+(demo|example|preview)(\s*\d+)?$/i, "")
    .replace(/\s+\d+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!t) t = humanize(item);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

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
