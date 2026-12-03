// Sites: teardowns of real product UI. Shared by the content tools (tools/sites), the database
// schema (@cc/db), the web app and the MCP server, so a part means the same thing everywhere.
import { z } from "zod";
import { isComponentType } from "./taxonomy.ts";
import { typeLabel } from "./text.ts";

export const SITE_CATEGORIES = [
  "analytics",
  "observability",
  "developer-tools",
  "productivity",
  "scheduling",
  "design",
  "content",
  "government",
  "cloud",
  "social",
] as const;
export type SiteCategory = (typeof SITE_CATEGORIES)[number];

const CATEGORY_LABELS: Record<SiteCategory, string> = {
  analytics: "Analytics",
  observability: "Observability",
  "developer-tools": "Developer tools",
  productivity: "Productivity",
  scheduling: "Scheduling",
  design: "Design and whiteboards",
  content: "Reference and content",
  government: "Public services",
  cloud: "Cloud platforms",
  social: "Social",
};

export function siteCategoryLabel(category: string): string {
  return CATEGORY_LABELS[category as SiteCategory] ?? typeLabel(category);
}

/** How the screenshots were taken: an automated public capture, a local run, or by hand. */
export const CAPTURE_METHODS = ["public", "local", "manual"] as const;
export type CaptureMethod = (typeof CAPTURE_METHODS)[number];

/**
 * How sure we are about what a part is built with.
 * - confirmed: a primary source (the product's own open code, design system docs or blog).
 * - likely: indirect evidence (class prefixes in served HTML, older open code, job posts).
 * - own: designed in house with no public code.
 */
export const BUILT_WITH_TAGS = ["confirmed", "likely", "own"] as const;
export type BuiltWithTag = (typeof BUILT_WITH_TAGS)[number];

export const BUILT_WITH_LABELS: Record<BuiltWithTag, string> = {
  confirmed: "Confirmed",
  likely: "Likely",
  own: "Own design",
};

/** Only approved parts are public. Drafts wait for review; hidden parts were judged too weak. */
export const PART_STATUSES = ["draft", "approved", "hidden"] as const;
export type PartStatus = (typeof PART_STATUSES)[number];

export const SCREEN_VARIANTS = ["light", "dark", "phone"] as const;
export type ScreenVariant = (typeof SCREEN_VARIANTS)[number];

/** A box in relative coordinates (0–1) of the screenshot it sits on. */
export interface PartBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * A part cut out of its screenshot with a little context, as its own image (light, and dark when
 * the site has one). `tone` is the colour at the crop's edges, so the stage it sits on can match
 * and the crop blends in instead of ending in a hard cut.
 */
export interface PartCrop {
  light: string;
  dark: string | null;
  width: number;
  height: number;
  tone: { light: string; dark: string | null };
}

/**
 * A product's own icon (R2 key). `tone` is set for transparent icons: a "dark" mark needs a light
 * tile on dark pages, a "light" mark a dark tile on light pages; opaque icons need neither.
 */
export interface SiteLogo {
  key: string;
  tone: "dark" | "light" | null;
}

export interface BuiltWithClaim {
  /** What it is built with, e.g. "@grafana/ui TimeRangePicker" or "Radix UI". */
  name: string;
  tag: BuiltWithTag;
  /** Required for confirmed and likely: where the evidence is. */
  url: string | null;
  note: string | null;
}

export interface PartMatch {
  /** `app.previews.id` (`<lib>/<item>`). */
  id: string;
  /** Visual similarity, 0–1 (higher is closer). Only comparable within one part. */
  score: number;
}

const httpsUrl = z
  .string()
  .url()
  .refine((value) => value.startsWith("https://"), "Use an https:// URL");

export const builtWithClaimSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    tag: z.enum(BUILT_WITH_TAGS),
    url: httpsUrl.nullable().default(null),
    note: z.string().trim().min(1).max(400).nullable().default(null),
  })
  .refine((claim) => claim.tag === "own" || claim.url !== null, {
    message: "Confirmed and likely claims need a source URL",
    path: ["url"],
  });

const unit = z.number().min(0).max(1);

export const partBoxSchema = z
  .object({ x: unit, y: unit, w: unit.positive(), h: unit.positive() })
  .refine((box) => box.x + box.w <= 1.0001 && box.y + box.h <= 1.0001, {
    message: "Box must stay inside the screenshot",
  });

export const partMatchSchema = z.object({
  id: z
    .string()
    .min(3)
    .max(200)
    .regex(/^[^/\s]+\/\S+$/),
  score: z.number().min(0).max(1),
});

export const componentTypeSchema = z
  .string()
  .refine(isComponentType, { message: "Not a component type in @cc/core TYPES" });

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const slugSchema = z.string().min(1).max(60).regex(SLUG_RE, "lower-case-kebab slugs only");

/** Clamp, round to 4 decimals and keep the box inside the image. */
export function normalizeBox(box: PartBox): PartBox {
  const r = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 10_000) / 10_000;
  const x = r(box.x);
  const y = r(box.y);
  return { x, y, w: r(Math.min(box.w, 1 - x)), h: r(Math.min(box.h, 1 - y)) };
}

/** Pixel rect of a relative box on an image of the given size (at least 1×1, inside the image). */
export function boxToPixels(
  box: PartBox,
  width: number,
  height: number,
): { left: number; top: number; width: number; height: number } {
  const left = Math.min(width - 1, Math.max(0, Math.round(box.x * width)));
  const top = Math.min(height - 1, Math.max(0, Math.round(box.y * height)));
  return {
    left,
    top,
    width: Math.max(1, Math.min(width - left, Math.round(box.w * width))),
    height: Math.max(1, Math.min(height - top, Math.round(box.h * height))),
  };
}

/** Matches that point at previews that still exist, best first, at most `max`. */
export function liveMatches(
  matches: readonly PartMatch[],
  exists: (id: string) => boolean,
  max = 3,
): PartMatch[] {
  return [...matches]
    .filter((m) => exists(m.id))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, max);
}

export interface PromptMatch {
  library: string;
  title: string;
  install: string | null;
  licence: string | null;
  url?: string | null;
}

export interface PromptInput {
  site: string;
  siteUrl: string;
  label: string;
  componentType: string;
  notes: string | null;
  builtWith: BuiltWithClaim | null;
  matches: readonly PromptMatch[];
  /** Absolute link back to the part on Kesai, if known. */
  kesaiUrl?: string | null;
}

/**
 * The "Build it like this" prompt for Claude, Cursor and friends: what the part is, the closest
 * installable component with its install command, and the style visible in the screenshot. Plain
 * text, so it pastes cleanly into any agent.
 */
export function buildPartPrompt(input: PromptInput): string {
  const type = typeLabel(input.componentType).toLowerCase();
  const article = /^[aeiou]/.test(type) ? "an" : "a";
  const [best, ...rest] = input.matches;
  const lines = [
    `Build ${article} ${type} component like the "${input.label}" in ${input.site} (${input.siteUrl}).`,
    "",
  ];
  if (best) {
    lines.push(
      `Start from ${best.library} ${best.title}${best.licence ? ` (${best.licence})` : ""}.`,
    );
    if (best.install) lines.push(`Install: ${best.install}`);
    if (rest.length) {
      lines.push(
        `Alternatives if it does not fit: ${rest
          .map((m) => `${m.library} ${m.title}${m.install ? ` (${m.install})` : ""}`)
          .join("; ")}.`,
      );
    }
    lines.push("");
  }
  if (input.notes) lines.push(`Visible style: ${input.notes}`, "");
  if (input.builtWith && input.builtWith.tag !== "own") {
    lines.push(
      `${input.site} builds it with ${input.builtWith.name} (${BUILT_WITH_LABELS[input.builtWith.tag].toLowerCase()}${input.builtWith.url ? `, ${input.builtWith.url}` : ""}).`,
      "",
    );
  }
  lines.push(
    "Match my project's existing stack, tokens and conventions instead of copying the original pixel for pixel. Keep it accessible: keyboard support, visible focus and proper labels.",
  );
  if (input.kesaiUrl) lines.push("", `Reference: ${input.kesaiUrl}`);
  return lines.join("\n");
}

// ---------------------------------------------------------------------------------------------
// References: whole screens as design references, by screen pattern (`find_references`).

/**
 * A small, fixed taxonomy of screen patterns. A screen carries one to three, most fitting first;
 * agents ask for references by pattern ("an analytics dashboard", "a settings form").
 */
export const SCREEN_PATTERNS = [
  "dashboard",
  "analytics",
  "table",
  "detail",
  "settings",
  "search",
  "editor",
  "calendar",
  "docs",
  "form",
  "auth",
  "pricing",
  "landing",
  "empty-state",
  "chat",
  "feed",
  "gallery",
  "navigation",
] as const;
export type ScreenPattern = (typeof SCREEN_PATTERNS)[number];

export const PATTERN_LABELS: Record<ScreenPattern, string> = {
  dashboard: "Dashboard",
  analytics: "Analytics",
  table: "Table or list",
  detail: "Detail page",
  settings: "Settings",
  search: "Search and command",
  editor: "Editor or canvas",
  calendar: "Calendar and scheduling",
  docs: "Docs and articles",
  form: "Form or flow",
  auth: "Sign in",
  pricing: "Pricing",
  landing: "Landing hero",
  "empty-state": "Empty state",
  chat: "Chat",
  feed: "Feed",
  gallery: "Gallery or catalog",
  navigation: "Navigation and menus",
};

/** Words agents use for a pattern, mapped to the canonical slug. */
const PATTERN_ALIASES: Record<string, ScreenPattern> = {
  overview: "dashboard",
  metrics: "dashboard",
  monitoring: "dashboard",
  charts: "analytics",
  reports: "analytics",
  report: "analytics",
  list: "table",
  "data-table": "table",
  grid: "gallery",
  record: "detail",
  profile: "detail",
  item: "detail",
  preferences: "settings",
  config: "settings",
  command: "search",
  "command-palette": "search",
  "command-menu": "search",
  results: "search",
  canvas: "editor",
  builder: "editor",
  whiteboard: "editor",
  scheduling: "calendar",
  booking: "calendar",
  schedule: "calendar",
  article: "docs",
  documentation: "docs",
  reading: "docs",
  flow: "form",
  wizard: "form",
  checkout: "form",
  onboarding: "form",
  login: "auth",
  signin: "auth",
  "sign-in": "auth",
  signup: "auth",
  plans: "pricing",
  hero: "landing",
  marketing: "landing",
  homepage: "landing",
  home: "landing",
  empty: "empty-state",
  blank: "empty-state",
  "zero-state": "empty-state",
  messages: "chat",
  conversation: "chat",
  assistant: "chat",
  composer: "chat",
  timeline: "feed",
  social: "feed",
  catalog: "gallery",
  store: "gallery",
  browse: "gallery",
  cards: "gallery",
  nav: "navigation",
  menu: "navigation",
  sidebar: "navigation",
};

/** "Table/list", "data table", "Command palette" → a canonical pattern, or null. */
export function resolvePattern(input: string): ScreenPattern | null {
  const words = input
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, "-")
    .replace(/[^a-z0-9/-]/g, "");
  if (!words) return null;
  const parts = words.split("/");
  const candidates = [words, ...parts, ...parts.map((w) => w.replace(/s$/, ""))];
  // Last resort, word by word: "landing-hero" → landing, "settings-form" → settings.
  candidates.push(...parts.flatMap((w) => w.split("-")));
  for (const candidate of candidates) {
    if ((SCREEN_PATTERNS as readonly string[]).includes(candidate))
      return candidate as ScreenPattern;
    const alias = PATTERN_ALIASES[candidate];
    if (alias) return alias;
  }
  return null;
}

export function patternLabel(pattern: string): string {
  return PATTERN_LABELS[pattern as ScreenPattern] ?? typeLabel(pattern);
}

/** A product screen (signed-in tool) or a website page (marketing, docs, public service). */
export const SCREEN_MODES = ["platform", "website"] as const;
export type ScreenMode = (typeof SCREEN_MODES)[number];

export const SCREEN_DENSITIES = ["dense", "balanced", "airy"] as const;
export type ScreenDensity = (typeof SCREEN_DENSITIES)[number];

export const SCREEN_THEMES = ["light", "dark"] as const;
export type ScreenTheme = (typeof SCREEN_THEMES)[number];

/** How a measured value was obtained. */
export const SPEC_METHODS = ["dom", "screenshot", "manual"] as const;
export type SpecMethod = (typeof SPEC_METHODS)[number];

/**
 * Measurable facts about a screen, usable as a starting spec. `dom` values are computed styles
 * read at capture time (visible elements only), `screenshot` values come from the image.
 */
export interface ScreenSpecs {
  /** Font sizes in CSS px, by share of visible text, most used first. */
  typeSizes?: number[];
  /** Most used font families (first family of each stack). */
  fonts?: string[];
  /** Padding and gap values in CSS px that recur, ascending. */
  spacing?: number[];
  /** 4 or 8 when nearly every spacing value is a multiple of it. */
  grid?: 4 | 8;
  /** Corner radii in CSS px that recur, most used first (pills excluded). */
  radius?: number[];
  /** Distinct saturated hues used by the interface itself (charts and images excluded). */
  accentCount?: number;
  accents?: string[];
  /** Median height of buttons, inputs and tabs, CSS px. */
  controlHeight?: number;
  /** Key colours as tokens (#rrggbb). */
  palette?: {
    background: string;
    surface?: string;
    text: string;
    mutedText?: string;
    border?: string;
    accent?: string;
  };
  /** How each value was obtained. */
  method: Partial<Record<Exclude<keyof ScreenSpecs, "method">, SpecMethod>>;
}

const px = z.number().min(0).max(400);
const hexColor = z.string().regex(/^#[0-9a-f]{6}$/, "Use #rrggbb (lower case)");
export const screenSpecsSchema = z
  .object({
    typeSizes: z.array(px).max(8).optional(),
    fonts: z.array(z.string().trim().min(1).max(60)).max(3).optional(),
    spacing: z.array(px).max(8).optional(),
    grid: z.union([z.literal(4), z.literal(8)]).optional(),
    radius: z.array(px).max(4).optional(),
    accentCount: z.number().int().min(0).max(12).optional(),
    accents: z.array(hexColor).max(6).optional(),
    controlHeight: px.optional(),
    palette: z
      .object({
        background: hexColor,
        surface: hexColor.optional(),
        text: hexColor,
        mutedText: hexColor.optional(),
        border: hexColor.optional(),
        accent: hexColor.optional(),
      })
      .strict()
      .optional(),
    method: z.record(z.string(), z.enum(SPEC_METHODS)).default({}),
  })
  .strict();

/** Words that praise without saying how: a "why it works" note names the mechanism instead. */
export const GENERIC_PRAISE =
  /\b(clean|modern|sleek|beautiful|stunning|intuitive|user[- ]friendly|elegant|nice|great|polished|seamless|delightful|gorgeous|slick|best[- ]in[- ]class)\b/i;

/** One transferable, mechanism-level observation about why a screen works. */
export const whyNoteSchema = z
  .string()
  .trim()
  .min(24)
  .max(200)
  .refine((note) => !GENERIC_PRAISE.test(note), {
    message: "Name the mechanism, not praise (no clean, modern, intuitive…)",
  });

/**
 * A few-line, DESIGN.md-style digest of measured specs, for agents and for the page:
 * "Type 13/12/20px (Inter) · spacing 4/8/16 on a 4px grid · radius 4px · 1 accent #3d71d9 ·
 * 32px controls · on #ffffff, text #1f2328".
 */
export function specsDigest(specs: ScreenSpecs | null | undefined): string | null {
  if (!specs) return null;
  const bits: string[] = [];
  const list = (values: readonly number[]) => values.map((v) => `${v}`).join("/");
  if (specs.typeSizes?.length) {
    bits.push(
      `type ${list(specs.typeSizes)}px${specs.fonts?.length ? ` (${specs.fonts.join(", ")})` : ""}`,
    );
  }
  if (specs.spacing?.length) {
    bits.push(`spacing ${list(specs.spacing)}${specs.grid ? ` on a ${specs.grid}px grid` : "px"}`);
  }
  if (specs.radius?.length) bits.push(`radius ${list(specs.radius)}px`);
  if (specs.accentCount !== undefined) {
    const shown = specs.accents?.slice(0, 2).join(", ");
    bits.push(
      specs.accentCount === 0
        ? "no accent colour"
        : `${specs.accentCount} accent${specs.accentCount === 1 ? "" : "s"}${shown ? ` (${shown})` : ""}`,
    );
  }
  if (specs.controlHeight) bits.push(`${specs.controlHeight}px controls`);
  if (specs.palette) {
    bits.push(`text ${specs.palette.text} on ${specs.palette.background}`);
  }
  if (!bits.length) return null;
  const text = bits.join(" · ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
