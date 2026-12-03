// The reviewed content for every site: one human-readable `content/<slug>/site.json` per site,
// next to its compressed screenshots (`<screen>.<variant>.webp`). Capture fills in sizes and part
// boxes, match fills in `matches`, a person (or agent) sets `status` after looking at both.
import fs from "node:fs";
import path from "node:path";
import {
  BUILT_WITH_TAGS,
  builtWithClaimSchema,
  CAPTURE_METHODS,
  componentTypeSchema,
  PART_STATUSES,
  partBoxSchema,
  partMatchSchema,
  SCREEN_DENSITIES,
  SCREEN_MODES,
  SCREEN_PATTERNS,
  SCREEN_VARIANTS,
  type ScreenVariant,
  SITE_CATEGORIES,
  screenSpecsSchema,
  slugSchema,
  whyNoteSchema,
} from "@cc/core/sites";
import { z } from "zod";
import { CONTENT_DIR } from "./paths.ts";

const selector = z.string().trim().min(1).max(300);

/** Browser steps before a screenshot: open a menu, focus an input, scroll a panel into view. */
export const captureStepSchema = z.discriminatedUnion("do", [
  z.object({ do: z.literal("click"), selector }),
  z.object({ do: z.literal("hover"), selector }),
  z.object({ do: z.literal("focus"), selector }),
  z.object({ do: z.literal("fill"), selector, text: z.string().max(200) }),
  z.object({ do: z.literal("press"), key: z.string().min(1).max(40) }),
  z.object({ do: z.literal("wait"), ms: z.number().int().min(0).max(15_000) }),
  z.object({ do: z.literal("waitFor"), selector }),
  z.object({ do: z.literal("scroll"), y: z.number().int().min(0).max(20_000) }),
]);
export type CaptureStep = z.infer<typeof captureStepSchema>;

export const captureSchema = z
  .object({
    /** Wait for this selector before anything else. */
    waitFor: selector.optional(),
    /** Extra settle time after load and steps (charts, fonts). */
    settleMs: z.number().int().min(0).max(15_000).default(1500),
    steps: z.array(captureStepSchema).max(20).default([]),
    /** Hidden before capture (cookie banners, promo bars). */
    hide: z.array(selector).max(30).default([]),
    /** Blurred before capture (avatars, names): no personal content in screenshots. */
    redact: z.array(selector).max(30).default([]),
    /** Desktop viewport. */
    viewport: z
      .object({
        width: z.number().int().min(800).max(1920),
        height: z.number().int().min(600).max(2400),
      })
      .default({ width: 1440, height: 900 }),
    /** Variants to capture. Light is always captured. */
    dark: z.union([z.boolean(), z.object({ url: z.string().url() })]).default(false),
    phone: z.boolean().default(false),
  })
  .strict();
export type CaptureConfig = z.infer<typeof captureSchema>;

export const partSchema = z
  .object({
    slug: slugSchema,
    label: z.string().trim().min(1).max(60),
    type: componentTypeSchema,
    /** DOM selector the capture measures for `box` (preferred: re-capturable and auditable). */
    selector: selector.optional(),
    /** Selector on the phone layout, if the part is visible there. */
    phoneSelector: selector.optional(),
    /** Pixels added around the measured element. */
    pad: z.number().int().min(0).max(40).default(4),
    box: partBoxSchema.optional(),
    boxPhone: partBoxSchema.optional(),
    builtWith: builtWithClaimSchema.nullable().default(null),
    /** Visible style in words, for the "Build it like this" prompt. */
    notes: z.string().trim().min(1).max(400).nullable().default(null),
    status: z.enum(PART_STATUSES).default("draft"),
    /** Why a part is hidden or still a draft, for whoever reviews it next. */
    review: z.string().trim().max(300).optional(),
    matches: z.array(partMatchSchema).max(12).default([]),
  })
  .strict()
  .refine((p) => p.selector || p.box, {
    message: "A part needs a selector (measured at capture) or a manual box",
  });
export type Part = z.infer<typeof partSchema>;

export const screenSchema = z
  .object({
    slug: slugSchema,
    title: z.string().trim().min(1).max(60),
    /** The public page this screen shows. */
    url: z.string().url(),
    /** Screen patterns this screen is a reference for, most fitting first. */
    patterns: z.array(z.enum(SCREEN_PATTERNS)).max(3).default([]),
    /** A product screen (platform) or a public page (website). */
    mode: z.enum(SCREEN_MODES).optional(),
    density: z.enum(SCREEN_DENSITIES).optional(),
    /**
     * Whether the whole screen is offered as a design reference (`find_references`). Approved
     * needs patterns, mode, density, 2–4 "why it works" notes and measured specs.
     */
    reference: z.enum(PART_STATUSES).default("draft"),
    /** Why a screen is not (yet) a reference, for whoever reviews it next. */
    referenceReview: z.string().trim().max(300).optional(),
    /** Short, mechanism-level observations an agent can transfer: why this screen works. */
    why: z.array(whyNoteSchema).max(4).default([]),
    capture: captureSchema.default(captureSchema.parse({})),
    capturedAt: z.string().datetime().optional(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
    phoneWidth: z.number().int().positive().optional(),
    phoneHeight: z.number().int().positive().optional(),
    variants: z.array(z.enum(SCREEN_VARIANTS)).default([]),
    /** Measured at capture (`--specs-only` refreshes them without new screenshots). */
    specs: screenSpecsSchema.optional(),
    parts: z.array(partSchema).max(40).default([]),
  })
  .strict();
export type Screen = z.infer<typeof screenSchema>;

export const siteSchema = z
  .object({
    slug: slugSchema,
    name: z.string().trim().min(1).max(60),
    url: z.string().url(),
    category: z.enum(SITE_CATEGORIES),
    summary: z.string().trim().min(10).max(240),
    ossAlternativeTo: z.string().trim().min(1).max(60).nullable().default(null),
    captureMethod: z.enum(CAPTURE_METHODS).default("public"),
    position: z.number().int().min(0).default(100),
    /**
     * The product's own icon, fetched by `src/logo.ts` into `logo.png` next to this file.
     * `from` overrides the page read for icon links; `source` records where it came from.
     */
    logo: z
      .object({ from: z.string().url().optional(), source: z.string().url().optional() })
      .strict()
      .optional(),
    /** `<screen>/<part>`: the part that represents this site in the gallery. */
    hero: z
      .string()
      .regex(/^[a-z0-9-]+\/[a-z0-9-]+$/)
      .optional(),
    archived: z.boolean().default(false),
    builtWith: z.array(builtWithClaimSchema).max(12).default([]),
    screens: z.array(screenSchema).min(1).max(8),
  })
  .strict();
export type Site = z.infer<typeof siteSchema>;

export { BUILT_WITH_TAGS };

export function siteDir(slug: string, contentDir = CONTENT_DIR): string {
  return path.join(contentDir, slug);
}

export function siteFile(slug: string, contentDir = CONTENT_DIR): string {
  return path.join(siteDir(slug, contentDir), "site.json");
}

/** `content/<site>/<screen>.<variant>.webp` */
export function imageFile(
  site: string,
  screen: string,
  variant: ScreenVariant,
  contentDir = CONTENT_DIR,
): string {
  return path.join(siteDir(site, contentDir), `${screen}.${variant}.webp`);
}

/** `content/<site>/logo.png`: the product's own icon, 128px, unchanged otherwise. */
export function logoFile(site: string, contentDir = CONTENT_DIR): string {
  return path.join(siteDir(site, contentDir), "logo.png");
}

export function parseSite(raw: unknown, label = "site.json"): Site {
  const result = siteSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .slice(0, 8)
      .map((i) => `  ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new Error(`${label} is invalid:\n${issues}`);
  }
  const site = result.data;
  const screens = new Set<string>();
  if (site.hero) {
    const [heroScreen, heroPart] = site.hero.split("/");
    const found = site.screens
      .find((s) => s.slug === heroScreen)
      ?.parts.find((p) => p.slug === heroPart);
    if (!found) throw new Error(`${label}: hero ${site.hero} is not a part`);
    if (found.status === "hidden") throw new Error(`${label}: hero ${site.hero} is hidden`);
  }
  for (const screen of site.screens) {
    if (screens.has(screen.slug)) throw new Error(`${label}: duplicate screen ${screen.slug}`);
    if (new Set(screen.patterns).size !== screen.patterns.length) {
      throw new Error(`${label}: ${screen.slug} repeats a pattern`);
    }
    screens.add(screen.slug);
    const parts = new Set<string>();
    for (const part of screen.parts) {
      if (parts.has(part.slug)) {
        throw new Error(`${label}: duplicate part ${screen.slug}/${part.slug}`);
      }
      parts.add(part.slug);
    }
  }
  return site;
}

export function loadSite(slug: string, contentDir = CONTENT_DIR): Site {
  const file = siteFile(slug, contentDir);
  const site = parseSite(JSON.parse(fs.readFileSync(file, "utf8")), path.relative(".", file));
  if (site.slug !== slug) throw new Error(`${file}: slug "${site.slug}" must match its folder`);
  return site;
}

export function listSiteSlugs(contentDir = CONTENT_DIR): string[] {
  if (!fs.existsSync(contentDir)) return [];
  return fs
    .readdirSync(contentDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(contentDir, d.name, "site.json")))
    .map((d) => d.name)
    .sort();
}

export function loadSites(contentDir = CONTENT_DIR, only?: readonly string[]): Site[] {
  return listSiteSlugs(contentDir)
    .filter((slug) => !only?.length || only.includes(slug))
    .map((slug) => loadSite(slug, contentDir));
}

/** Stable, diff-friendly JSON: two-space indent, boxes and matches kept on one line each. */
export function formatSite(site: Site): string {
  // Short arrays of numbers (measured type sizes, spacing, radii) stay on one line.
  const json = JSON.stringify(site, null, 2).replace(
    /\[\n\s+(-?[\d.]+(?:,\n\s+-?[\d.]+)*)\n\s+\]/g,
    (_, items: string) => `[${items.split(/,\s+/).join(", ")}]`,
  );
  // Collapse small objects ({ x, y, w, h } and { id, score }) onto one line for readable diffs.
  return `${json.replace(
    /\{\n\s+"(x|id)": ([^\n]+)\n(?:\s+"[a-z]+": [^\n{}[\]]+\n)+\s+\}/g,
    (block) =>
      block
        .replace(/\s*\n\s*/g, " ")
        .replace("{ ", "{ ")
        .replace(" }", " }"),
  )}\n`;
}

export function saveSite(site: Site, contentDir = CONTENT_DIR): void {
  const valid = parseSite(site, site.slug);
  fs.writeFileSync(siteFile(site.slug, contentDir), formatSite(valid));
}

export interface ContentProblem {
  site: string;
  message: string;
}

/**
 * Everything a reviewer would otherwise have to remember: screenshots present for every captured
 * variant, every part measured, approved parts with matches, and confirmed/likely claims sourced.
 */
export function checkSite(site: Site, contentDir = CONTENT_DIR): ContentProblem[] {
  const problems: ContentProblem[] = [];
  const add = (message: string) => problems.push({ site: site.slug, message });
  for (const screen of site.screens) {
    if (!screen.variants.includes("light"))
      add(`${screen.slug}: not captured yet (no light image)`);
    for (const variant of screen.variants) {
      if (!fs.existsSync(imageFile(site.slug, screen.slug, variant, contentDir))) {
        add(`${screen.slug}: missing ${variant} screenshot`);
      }
    }
    if (screen.variants.length && (!screen.width || !screen.height || !screen.capturedAt)) {
      add(`${screen.slug}: captured but missing width/height/capturedAt`);
    }
    if (!screen.patterns.length) add(`${screen.slug}: no screen pattern`);
    if (!screen.mode) add(`${screen.slug}: no mode (platform or website)`);
    if (!screen.density) add(`${screen.slug}: no density (dense, balanced or airy)`);
    if (screen.reference === "approved") {
      if (screen.why.length < 2) add(`${screen.slug}: approved reference needs 2–4 why notes`);
      if (!screen.specs || Object.keys(screen.specs.method).length === 0) {
        add(`${screen.slug}: approved reference without measured specs`);
      }
    }
    if (screen.reference === "hidden" && !screen.referenceReview) {
      add(`${screen.slug}: hidden reference without a referenceReview note`);
    }
    if (screen.specs) {
      for (const key of Object.keys(screen.specs) as (keyof typeof screen.specs)[]) {
        if (key !== "method" && screen.specs[key] !== undefined && !screen.specs.method[key]) {
          add(`${screen.slug}: specs.${key} has no method (how it was obtained)`);
        }
      }
    }
    for (const part of screen.parts) {
      const id = `${screen.slug}/${part.slug}`;
      if (!part.box) add(`${id}: no box (capture did not find "${part.selector}")`);
      if (part.status === "approved" && part.matches.length === 0) {
        add(`${id}: approved without matches`);
      }
      if (part.status === "hidden" && !part.review) add(`${id}: hidden without a review note`);
    }
  }
  return problems;
}
