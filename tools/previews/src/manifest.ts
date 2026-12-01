/** The `dist/manifest.json` written by `build.mjs` and its mapping to `app.previews` rows. */
import { ADAPTERS, type Adapter, type PreviewFacts, type PreviewTone } from "@cc/core/types";
import type { NewPreview } from "@cc/db";

export interface ManifestItem {
  title: string | null;
  description: string | null;
  componentType: string | null;
  role: string | null;
  path: string;
  thumbs?: { light: string; dark: string; phone: string };
  /** `{ desktop, phone }` from the gate (older manifests store a single number). */
  height?: { desktop?: number; phone?: number } | number | null;
  facts?: PreviewFacts | null;
  size?: { totalGzipKB?: number; incrementalGzipKB?: number } | null;
  install?: string | null;
  sourceFile?: string | null;
}

export interface ManifestLibrary {
  name: string;
  adapter: string;
  status: string;
  symptom?: string;
  credit: {
    library: string;
    author: string | null;
    licence: string;
    sourceUrl: string | null;
    repo: string | null;
  };
  items: Record<string, ManifestItem>;
}

export interface PreviewManifest {
  generatedAt: string;
  libraries: Record<string, ManifestLibrary>;
  totals?: { passed: number; failed: number; libraries: number };
}

/** `dist/<lib>/tones.json` and `dist/<lib>/open.json`, keyed by library slug then item name. */
export interface ManifestSidecars {
  tones?: Record<string, Record<string, PreviewTone>>;
  open?: Record<string, Record<string, { height: number } | null>>;
}

const isAdapter = (value: string): value is Adapter =>
  (ADAPTERS as readonly string[]).includes(value);

/** `<lib>/thumbs/x-light.webp` → `<lib>/thumbs/x-card-light.webp` (written by cards.mjs). */
export function cardPath(thumb: string | undefined, mode: "light" | "dark"): string | null {
  if (!thumb) return null;
  const suffix = `-${mode}.webp`;
  return thumb.endsWith(suffix) ? `${thumb.slice(0, -suffix.length)}-card-${mode}.webp` : null;
}

function heights(height: ManifestItem["height"]) {
  if (typeof height === "number") return { desktop: height, phone: null };
  return { desktop: height?.desktop ?? null, phone: height?.phone ?? null };
}

/** Map every passing manifest item to an `app.previews` row. */
export function manifestToPreviews(
  manifest: PreviewManifest,
  sidecars: ManifestSidecars = {},
): NewPreview[] {
  const rows: NewPreview[] = [];
  for (const [slug, lib] of Object.entries(manifest.libraries)) {
    const adapter: Adapter = isAdapter(lib.adapter) ? lib.adapter : "registry";
    for (const [name, item] of Object.entries(lib.items)) {
      if (!item.path) continue;
      const height = heights(item.height);
      rows.push({
        id: `${slug}/${name}`,
        librarySlug: slug,
        itemName: name,
        title: item.title ?? name,
        description: item.description ?? null,
        componentType: item.componentType ?? "other",
        role: item.role ?? null,
        adapter,
        previewPath: item.path,
        thumbLight: item.thumbs?.light ?? null,
        thumbDark: item.thumbs?.dark ?? null,
        thumbPhone: item.thumbs?.phone ?? null,
        cardLight: cardPath(item.thumbs?.light, "light"),
        cardDark: cardPath(item.thumbs?.dark, "dark"),
        heightDesktop: height.desktop,
        heightPhone: height.phone,
        sizeTotalGzipKb: item.size?.totalGzipKB ?? null,
        sizeIncrementalGzipKb: item.size?.incrementalGzipKB ?? null,
        facts: item.facts ?? null,
        credit: lib.credit ?? null,
        tone: sidecars.tones?.[slug]?.[name] ?? null,
        installCmd: item.install ?? null,
        sourceFile: item.sourceFile ?? null,
        autoOpen: Boolean(sidecars.open?.[slug]?.[name]),
      });
    }
  }
  return rows;
}
