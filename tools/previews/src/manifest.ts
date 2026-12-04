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

const SAFE_SLUG = /^[a-z0-9][a-z0-9-]*$/;
const SAFE_ITEM_NAME = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;
const SAFE_INSTALL_PREFIX = /^(npx|pnpm dlx|bunx|npm install|pnpm add|yarn add|bun add)\s+/;
const SHELL_META = /[;&|`$<>()\r\n\\]/;

/** Validate a relative asset/preview path emitted by Job 2 stays inside `<slug>/...`. */
export function safePreviewPath(value: string | null | undefined, slug: string): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith("/") || trimmed.includes("\\") || trimmed.includes("\0")) {
    return null;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null;
  const parts = trimmed.split("/");
  if (parts.length < 2 || parts[0] !== slug) return null;
  if (parts.some((p) => !p || p === "." || p === "..")) return null;
  return trimmed;
}

/** Reject untrusted install commands that contain shell metacharacters or unknown prefixes. */
export function sanitizeInstallCmd(cmd: string | null | undefined): string | null {
  if (!cmd) return null;
  const trimmed = cmd.trim();
  if (!trimmed || trimmed.length > 240) return null;
  if (!SAFE_INSTALL_PREFIX.test(trimmed) || SHELL_META.test(trimmed)) return null;
  return trimmed;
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
    if (!SAFE_SLUG.test(slug)) continue;
    const adapter: Adapter = isAdapter(lib.adapter) ? lib.adapter : "registry";
    for (const [name, item] of Object.entries(lib.items)) {
      if (!SAFE_ITEM_NAME.test(name)) continue;
      const previewPath = safePreviewPath(item.path, slug);
      if (!previewPath) continue;
      const thumbLight = safePreviewPath(item.thumbs?.light, slug);
      const thumbDark = safePreviewPath(item.thumbs?.dark, slug);
      const thumbPhone = safePreviewPath(item.thumbs?.phone, slug);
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
        previewPath,
        thumbLight,
        thumbDark,
        thumbPhone,
        cardLight: cardPath(thumbLight ?? undefined, "light"),
        cardDark: cardPath(thumbDark ?? undefined, "dark"),
        heightDesktop: height.desktop,
        heightPhone: height.phone,
        sizeTotalGzipKb: item.size?.totalGzipKB ?? null,
        sizeIncrementalGzipKb: item.size?.incrementalGzipKB ?? null,
        facts: item.facts ?? null,
        credit: lib.credit ?? null,
        tone: sidecars.tones?.[slug]?.[name] ?? null,
        installCmd: sanitizeInstallCmd(item.install),
        sourceFile: safePreviewPath(item.sourceFile, slug),
        autoOpen: Boolean(sidecars.open?.[slug]?.[name]),
      });
    }
  }
  return rows;
}
