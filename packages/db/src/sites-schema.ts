// Sites: teardowns of real product UI (`/sites`). Content is written by tools/sites from reviewed
// JSON in git; the web app and the MCP server only read it. Production gets these tables from
// the Drizzle migrations in packages/db/drizzle (0001_sites, plus 0002_sites_grants for the roles,
// and 0003_screen_references for patterns, notes and specs).
import type {
  BuiltWithClaim,
  BuiltWithTag,
  CaptureMethod,
  PartBox,
  PartCrop,
  PartMatch,
  PartStatus,
  ScreenDensity,
  ScreenMode,
  ScreenPattern,
  ScreenSpecs,
  ScreenTheme,
  SiteCategory,
  SiteLogo,
} from "@cc/core/sites";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgSchema,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

// The same `app` schema as schema.ts (a second handle avoids a circular import).
const appSchema = pgSchema("app");

const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const sites = appSchema.table(
  "sites",
  {
    slug: text("slug").primaryKey(),
    name: text("name").notNull(),
    /** The product's public home, linked from every screenshot credit. */
    url: text("url").notNull(),
    category: text("category").$type<SiteCategory>().notNull(),
    summary: text("summary").notNull(),
    /** The proprietary product this one is an open-source alternative to, if any. */
    ossAlternativeTo: text("oss_alternative_to"),
    captureMethod: text("capture_method").$type<CaptureMethod>().notNull().default("public"),
    /** Site-wide "built with" evidence; every confirmed/likely claim carries a source URL. */
    builtWith: jsonb("built_with").$type<BuiltWithClaim[]>().notNull().default([]),
    position: integer("position").notNull().default(0),
    /** `app.site_parts.id` of the part that represents the site in the gallery. */
    hero: text("hero"),
    /** The product's own icon, for identification next to its name. */
    logo: jsonb("logo").$type<SiteLogo>(),
    /** Takedown switch: an archived site disappears from every page, search, sitemap and MCP. */
    archived: boolean("archived").notNull().default(false),
    updatedAt: updatedAt(),
  },
  (t) => [index("sites_category_idx").on(t.category)],
);

export const siteScreens = appSchema.table(
  "site_screens",
  {
    /** `<site>/<screen>` */
    id: text("id").primaryKey(),
    siteSlug: text("site_slug")
      .notNull()
      .references(() => sites.slug, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    position: integer("position").notNull().default(0),
    /** R2 keys under `sites/` on the preview origin. Light is always present. */
    imageLight: text("image_light").notNull(),
    imageDark: text("image_dark"),
    imagePhone: text("image_phone"),
    /** Small card image (desktop light, 640 wide) for the gallery. */
    thumb: text("thumb").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    phoneWidth: integer("phone_width"),
    phoneHeight: integer("phone_height"),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
    /** The public page the screenshot was taken from. */
    sourceUrl: text("source_url").notNull(),
    /** Screen patterns (a fixed taxonomy in @cc/core/sites), most fitting first. */
    patterns: jsonb("patterns").$type<ScreenPattern[]>().notNull().default([]),
    mode: text("mode").$type<ScreenMode>(),
    density: text("density").$type<ScreenDensity>(),
    /** Themes the screen is shown in, measured from the screenshots. */
    themes: jsonb("themes").$type<ScreenTheme[]>().notNull().default([]),
    /** Short, mechanism-level "why it works" notes, reviewed in git. */
    why: jsonb("why").$type<string[]>().notNull().default([]),
    /** Measured type sizes, spacing, radii, colours; each value says how it was obtained. */
    specs: jsonb("specs").$type<ScreenSpecs>(),
    /** Only approved screens are offered as references (`find_references`). */
    referenceStatus: text("reference_status").$type<PartStatus>().notNull().default("draft"),
    updatedAt: updatedAt(),
  },
  (t) => [index("site_screens_site_idx").on(t.siteSlug, t.position)],
);

export const siteParts = appSchema.table(
  "site_parts",
  {
    /** `<site>/<screen>/<part>` */
    id: text("id").primaryKey(),
    screenId: text("screen_id")
      .notNull()
      .references(() => siteScreens.id, { onDelete: "cascade" }),
    siteSlug: text("site_slug")
      .notNull()
      .references(() => sites.slug, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    label: text("label").notNull(),
    /** A type from @cc/core TYPES. */
    componentType: text("component_type").notNull(),
    position: integer("position").notNull().default(0),
    /** Relative (0–1) box on the desktop screenshot; `boxPhone` on the phone one, if shown. */
    box: jsonb("box").$type<PartBox>().notNull(),
    boxPhone: jsonb("box_phone").$type<PartBox>(),
    /** The part as its own image (R2 keys under `sites/`), written by the publish job. */
    crop: jsonb("crop").$type<PartCrop>(),
    builtWith: text("built_with").$type<BuiltWithTag>(),
    builtWithName: text("built_with_name"),
    builtWithUrl: text("built_with_url"),
    builtWithNote: text("built_with_note"),
    /** Visible style, in words, for the "Build it like this" prompt. */
    notes: text("notes"),
    /** Closest previews of the same type, best first. */
    matches: jsonb("matches").$type<PartMatch[]>().notNull().default([]),
    status: text("status").$type<PartStatus>().notNull().default("draft"),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("site_parts_screen_idx").on(t.screenId, t.position),
    index("site_parts_type_status_idx").on(t.componentType, t.status),
    check(
      "site_parts_built_with_source",
      sql`${t.builtWith} is null or ${t.builtWith} = 'own' or ${t.builtWithUrl} is not null`,
    ),
  ],
);

export type Site = typeof sites.$inferSelect;
export type NewSite = typeof sites.$inferInsert;
export type SiteScreen = typeof siteScreens.$inferSelect;
export type NewSiteScreen = typeof siteScreens.$inferInsert;
export type SitePart = typeof siteParts.$inferSelect;
export type NewSitePart = typeof siteParts.$inferInsert;
