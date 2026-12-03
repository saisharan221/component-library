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
