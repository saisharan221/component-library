import type {
  Adapter,
  LicenceClass,
  PreviewCredit,
  PreviewFacts,
  PreviewTone,
  SubmissionKind,
  SubmissionStatus,
} from "@cc/core/types";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  real,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Dedicated application schema kept outside Supabase's `public` Data API schema so
 * server-only tables (`shortlists`, `submissions`, etc.) are not exposed to anon/PostgREST roles.
 */
export const appSchema = pgSchema("app");

const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const libraries = appSchema.table(
  "libraries",
  {
    slug: text("slug").primaryKey(),
    name: text("name").notNull(),
    namespace: text("namespace"),
    homepage: text("homepage"),
    description: text("description"),
    adapter: text("adapter").$type<Adapter>().notNull(),
    framework: text("framework"),
    featured: boolean("featured").notNull().default(false),
    curated: boolean("curated").notNull().default(false),
    licence: text("licence"),
    licenceName: text("licence_name"),
    licenceClass: text("licence_class").$type<LicenceClass>().notNull().default("not-stated"),
    previewable: boolean("previewable").notNull().default(false),
    pricing: text("pricing"),
    author: text("author"),
    repo: text("repo"),
    stars: integer("stars"),
    pushedAt: timestamp("pushed_at", { withTimezone: true }),
    archived: boolean("archived").notNull().default(false),
    rankingScore: real("ranking_score").notNull().default(0),
    itemCount: integer("item_count").notNull().default(0),
    logoUrl: text("logo_url"),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("libraries_featured_ranking_idx").on(t.featured, t.rankingScore),
    index("libraries_adapter_idx").on(t.adapter),
  ],
);

export const items = appSchema.table(
  "items",
  {
    /** `<librarySlug>/<name>` */
    id: text("id").primaryKey(),
    librarySlug: text("library_slug")
      .notNull()
      .references(() => libraries.slug, { onDelete: "cascade" }),
    name: text("name").notNull(),
    title: text("title"),
    description: text("description"),
    componentType: text("component_type"),
    role: text("role"),
    installCmd: text("install_cmd"),
    dependencies: jsonb("dependencies").$type<string[]>().notNull().default([]),
    fileCount: integer("file_count").notNull().default(0),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("items_library_type_idx").on(t.librarySlug, t.componentType),
    index("items_type_idx").on(t.componentType),
  ],
);

export const previews = appSchema.table(
  "previews",
  {
    /** `<librarySlug>/<itemName>` */
    id: text("id").primaryKey(),
    librarySlug: text("library_slug")
      .notNull()
      .references(() => libraries.slug, { onDelete: "cascade" }),
    itemName: text("item_name").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    componentType: text("component_type").notNull(),
    role: text("role"),
    adapter: text("adapter").$type<Adapter>().notNull(),
    previewPath: text("preview_path").notNull(),
    thumbLight: text("thumb_light"),
    thumbDark: text("thumb_dark"),
    thumbPhone: text("thumb_phone"),
    cardLight: text("card_light"),
    cardDark: text("card_dark"),
    heightDesktop: integer("height_desktop"),
    heightPhone: integer("height_phone"),
    sizeTotalGzipKb: real("size_total_gzip_kb"),
    sizeIncrementalGzipKb: real("size_incremental_gzip_kb"),
    facts: jsonb("facts").$type<PreviewFacts>(),
    credit: jsonb("credit").$type<PreviewCredit>(),
    tone: jsonb("tone").$type<PreviewTone>(),
    installCmd: text("install_cmd"),
    sourceFile: text("source_file"),
    autoOpen: boolean("auto_open").notNull().default(false),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("previews_type_library_idx").on(t.componentType, t.librarySlug),
    index("previews_library_idx").on(t.librarySlug),
  ],
);

export const compareSets = appSchema.table("compare_sets", {
  type: text("type").primaryKey(),
  label: text("label").notNull(),
  entryIds: text("entry_ids").array().notNull().default([]),
  adapters: text("adapters").array().$type<Adapter[]>().notNull().default([]),
  libraryCount: integer("library_count").notNull().default(0),
  updatedAt: updatedAt(),
});

export const shortlists = appSchema.table(
  "shortlists",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clerkUserId: text("clerk_user_id").notNull(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    isPublic: boolean("is_public").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("shortlists_clerk_user_idx").on(t.clerkUserId)],
);

export const shortlistItems = appSchema.table(
  "shortlist_items",
  {
    shortlistId: uuid("shortlist_id")
      .notNull()
      .references(() => shortlists.id, { onDelete: "cascade" }),
    previewId: text("preview_id")
      .notNull()
      .references(() => previews.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.shortlistId, t.previewId] })],
);

export const submissions = appSchema.table("submissions", {
  id: uuid("id").primaryKey().defaultRandom(),
  clerkUserId: text("clerk_user_id"),
  kind: text("kind").$type<SubmissionKind>().notNull(),
  repoUrl: text("repo_url").notNull(),
  librarySlug: text("library_slug"),
  notes: text("notes"),
  status: text("status").$type<SubmissionStatus>().notNull().default("pending"),
  createdAt: createdAt(),
});

/**
 * Auth.md autonomous agent registrations (`POST /api/agent/auth`).
 * All secret handles (`identity_assertion`, `claim_token`, `claim_attempt_token`, `user_code`)
 * are stored only as SHA-256 hex digests — never in plaintext.
 */
export const agentRegistrations = appSchema.table(
  "agent_registrations",
  {
    /** Public opaque registration identifier (`reg_<hex>`). */
    id: text("id").primaryKey(),
    registrationType: text("registration_type").notNull().default("anonymous"),
    agentName: text("agent_name"),
    scopes: text("scopes").array().notNull().default(["mcp:read"]),
    assertionHash: text("assertion_hash").notNull().unique(),
    assertionExpiresAt: timestamp("assertion_expires_at", { withTimezone: true }).notNull(),
    claimTokenHash: text("claim_token_hash").unique(),
    claimExpiresAt: timestamp("claim_expires_at", { withTimezone: true }),
    claimAttemptTokenHash: text("claim_attempt_token_hash").unique(),
    claimUserCodeHash: text("claim_user_code_hash"),
    claimAttemptExpiresAt: timestamp("claim_attempt_expires_at", { withTimezone: true }),
    claimAttemptFailures: integer("claim_attempt_failures").notNull().default(0),
    claimTargetEmail: text("claim_target_email"),
    claimedByClerkUserId: text("claimed_by_clerk_user_id"),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    claimRedeemedAt: timestamp("claim_redeemed_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("agent_registrations_claimed_user_idx").on(t.claimedByClerkUserId)],
);

/**
 * Bearer access tokens (`ksm_...`) minted for registered agents and verified by `kesai-mcp`.
 * Only the SHA-256 hex digest is persisted; revocation sets `revoked_at`.
 */
export const agentTokens = appSchema.table(
  "agent_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    registrationId: text("registration_id")
      .notNull()
      .references(() => agentRegistrations.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    tokenPrefix: text("token_prefix").notNull(),
    scopes: text("scopes").array().notNull().default(["mcp:read"]),
    isPreClaim: boolean("is_pre_claim").notNull().default(true),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("agent_tokens_registration_idx").on(t.registrationId),
    index("agent_tokens_expires_idx").on(t.expiresAt),
  ],
);

export type Library = typeof libraries.$inferSelect;
export type NewLibrary = typeof libraries.$inferInsert;
export type Item = typeof items.$inferSelect;
export type NewItem = typeof items.$inferInsert;
export type Preview = typeof previews.$inferSelect;
export type NewPreview = typeof previews.$inferInsert;
export type CompareSet = typeof compareSets.$inferSelect;
export type NewCompareSet = typeof compareSets.$inferInsert;
export type Shortlist = typeof shortlists.$inferSelect;
export type NewShortlist = typeof shortlists.$inferInsert;
export type ShortlistItem = typeof shortlistItems.$inferSelect;
export type NewShortlistItem = typeof shortlistItems.$inferInsert;
export type Submission = typeof submissions.$inferSelect;
export type NewSubmission = typeof submissions.$inferInsert;
export type AgentRegistration = typeof agentRegistrations.$inferSelect;
export type NewAgentRegistration = typeof agentRegistrations.$inferInsert;
export type AgentToken = typeof agentTokens.$inferSelect;
export type NewAgentToken = typeof agentTokens.$inferInsert;

export * from "./sites-schema.ts";
