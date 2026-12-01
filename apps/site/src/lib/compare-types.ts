import type { Adapter, Facts } from "./catalog";

/** Everything one compare tile needs, serialisable for the island. */
export interface CompareEntry {
  id: string;
  lib: string;
  item: string;
  title: string;
  library: string;
  libraryUrl: string;
  componentUrl: string;
  homepage: string | null;
  author: string | null;
  licence: string;
  adapter: Adapter;
  adapterLabel: string;
  facts: Facts;
  sizeKB: number | null;
  install: string;
  path: string;
  sourceFile: string;
  thumbs: { light: string; dark: string; phone: string };
  height: { desktop: number; phone: number };
  featured: boolean;
  /** Thumbnail shows the open state; the live preview opens itself to match (desktop view). */
  autoOpen?: boolean;
  tone?: { light: string; dark: string };
  logo?: string | null;
}

export const VIEW_WIDTH = { desktop: 768, phone: 390 } as const;
/** Width the desktop thumbnails were captured at (the quality gate's desktop viewport). */
export const THUMB_CAPTURE_WIDTH = 1024;
export const FRAME_HEIGHT = 760;
export const MIN_STAGE = 180;

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The one-line facts summary shown on every tile (primitives · files · packages). */
export function factsLine(e: Pick<CompareEntry, "facts" | "adapter">) {
  const parts: string[] = [];
  if (e.facts.primitives.length) parts.push(e.facts.primitives.join(" + "));
  else if (e.adapter === "html") parts.push("No JavaScript");
  else parts.push("No headless primitive");
  if (e.facts.filesAdded) parts.push(plural(e.facts.filesAdded, "file"));
  parts.push(plural(e.facts.packages.length, "package"));
  return parts;
}
