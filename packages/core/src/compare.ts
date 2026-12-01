// Shared shape and sizing for compare tiles.
import type { Adapter, PreviewFacts } from "./types.ts";

/** Everything one compare tile needs, serialisable for the client. */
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
  facts: PreviewFacts;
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
export type CompareView = keyof typeof VIEW_WIDTH;
/** Width the desktop thumbnails were captured at (the quality gate's desktop viewport). */
export const THUMB_CAPTURE_WIDTH = 1024;
export const FRAME_HEIGHT = 760;
export const MIN_STAGE = 180;

/** "1 file", "3 files". */
export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** The one-line facts summary shown on every tile (primitives · files · packages). */
export function factsLine(entry: Pick<CompareEntry, "facts" | "adapter">): string[] {
  const parts: string[] = [];
  if (entry.facts.primitives.length) parts.push(entry.facts.primitives.join(" + "));
  else if (entry.adapter === "html") parts.push("No JavaScript");
  else parts.push("No headless library");
  if (entry.facts.filesAdded) parts.push(plural(entry.facts.filesAdded, "file"));
  parts.push(plural(entry.facts.packages.length, "package"));
  return parts;
}
