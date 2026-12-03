// Serializable data the home route loads (catalog.server.ts) and passes to each landing section.
// Every list may be empty on a fresh database; each section renders a clean fallback.

/** A real preview on the hero wall. `href` is the component page (`/c/<lib>/<item>`). */
export interface HeroTile {
  id: string;
  lib: string;
  item: string;
  library: string;
  title: string;
  /** Absolute URL of the light card thumbnail on the preview origin. */
  cardLight: string;
  /** Background behind the light thumbnail (the preview's own stage colour). */
  toneLight: string;
  href: string;
}

/** A library with a mark, for the strip and the wall. */
export interface StripLibrary {
  slug: string;
  name: string;
  logo: string | null;
  previews: number;
  featured: boolean;
}

/** One side of "Drag the line": a live preview of a component from one library. */
export interface SwipeSide {
  id: string;
  library: string;
  logo: string | null;
  /** Live preview URL; must be on the preview origin or it is not loaded. */
  src: string;
  /** Reported desktop height in px. */
  height: number;
  tone: string;
  href: string;
}

export interface SwipePair {
  type: string;
  label: string;
  left: SwipeSide;
  right: SwipeSide;
}

export interface ExplorerPick {
  id: string;
  library: string;
  title: string;
  cardLight: string;
  toneLight: string;
  href: string;
}

export interface ExplorerType {
  type: string;
  label: string;
  /** Previews in the comparison. */
  count: number;
  /** Libraries with this type. */
  libraries: number;
  picks: ExplorerPick[];
}

export interface ExplorerGroup {
  id: string;
  label: string;
  items: ExplorerType[];
}

export interface FeatureTourViewer {
  id: string;
  library: string;
  title: string;
  href: string;
  /** Absolute thumbnail URLs on the preview origin. */
  light: string;
  dark: string;
  phone: string;
  toneLight: string;
  toneDark: string;
  /** Absolute URL of the live preview page on the preview origin (empty when there is none). */
  path: string;
  /** Rendered content height in px at desktop and phone width. */
  height: { desktop: number; phone: number };
}

export interface FeatureTourCredit {
  id: string;
  library: string;
  author: string | null;
  licence: string;
  install: string;
  sourceUrl: string | null;
  /** Absolute URL of the bundled source JSON (`{ files: [{ path, content }] }`), or "". */
  sourceFile: string;
  adapter: string;
  title: string;
}

export interface FeatureTourFact {
  library: string;
  built: string;
  files: number;
  packages: number;
  kb: number | null;
}

export interface FeatureTourShortlistItem {
  /** Preview id (`lib/item`), starred into the real shortlist. */
  id: string;
  name: string;
  title: string;
  logo: string | null;
}

export interface FeatureTourData {
  viewer: FeatureTourViewer | null;
  credit: FeatureTourCredit | null;
  facts: FeatureTourFact[];
  shortlist: FeatureTourShortlistItem[];
}

/** Headline numbers for the proof row and section copy. */
export interface LandingStats {
  /** Libraries indexed (not archived), with or without previews. */
  libraries: number;
  previews: number;
  /** Distinct libraries with at least one live preview. */
  previewLibraryCount: number;
  compareSets: number;
  items: number;
}
