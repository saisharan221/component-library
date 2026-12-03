CREATE SCHEMA IF NOT EXISTS "app";
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app"."compare_sets" (
	"type" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"entry_ids" text[] DEFAULT '{}' NOT NULL,
	"adapters" text[] DEFAULT '{}' NOT NULL,
	"library_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app"."items" (
	"id" text PRIMARY KEY NOT NULL,
	"library_slug" text NOT NULL,
	"name" text NOT NULL,
	"title" text,
	"description" text,
	"component_type" text,
	"role" text,
	"install_cmd" text,
	"dependencies" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"file_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app"."libraries" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"namespace" text,
	"homepage" text,
	"description" text,
	"adapter" text NOT NULL,
	"framework" text,
	"featured" boolean DEFAULT false NOT NULL,
	"curated" boolean DEFAULT false NOT NULL,
	"licence" text,
	"licence_name" text,
	"licence_class" text DEFAULT 'not-stated' NOT NULL,
	"previewable" boolean DEFAULT false NOT NULL,
	"pricing" text,
	"author" text,
	"repo" text,
	"stars" integer,
	"pushed_at" timestamp with time zone,
	"archived" boolean DEFAULT false NOT NULL,
	"ranking_score" real DEFAULT 0 NOT NULL,
	"item_count" integer DEFAULT 0 NOT NULL,
	"logo_url" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app"."previews" (
	"id" text PRIMARY KEY NOT NULL,
	"library_slug" text NOT NULL,
	"item_name" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"component_type" text NOT NULL,
	"role" text,
	"adapter" text NOT NULL,
	"preview_path" text NOT NULL,
	"thumb_light" text,
	"thumb_dark" text,
	"thumb_phone" text,
	"card_light" text,
	"card_dark" text,
	"height_desktop" integer,
	"height_phone" integer,
	"size_total_gzip_kb" real,
	"size_incremental_gzip_kb" real,
	"facts" jsonb,
	"credit" jsonb,
	"tone" jsonb,
	"install_cmd" text,
	"source_file" text,
	"auto_open" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app"."shortlist_items" (
	"shortlist_id" uuid NOT NULL,
	"preview_id" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shortlist_items_shortlist_id_preview_id_pk" PRIMARY KEY("shortlist_id","preview_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app"."shortlists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_user_id" text NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"is_public" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shortlists_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app"."submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_user_id" text,
	"kind" text NOT NULL,
	"repo_url" text NOT NULL,
	"library_slug" text,
	"notes" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "app"."items" ADD CONSTRAINT "items_library_slug_libraries_slug_fk" FOREIGN KEY ("library_slug") REFERENCES "app"."libraries"("slug") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "app"."previews" ADD CONSTRAINT "previews_library_slug_libraries_slug_fk" FOREIGN KEY ("library_slug") REFERENCES "app"."libraries"("slug") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "app"."shortlist_items" ADD CONSTRAINT "shortlist_items_shortlist_id_shortlists_id_fk" FOREIGN KEY ("shortlist_id") REFERENCES "app"."shortlists"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "app"."shortlist_items" ADD CONSTRAINT "shortlist_items_preview_id_previews_id_fk" FOREIGN KEY ("preview_id") REFERENCES "app"."previews"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "items_library_type_idx" ON "app"."items" USING btree ("library_slug","component_type");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "items_type_idx" ON "app"."items" USING btree ("component_type");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "libraries_featured_ranking_idx" ON "app"."libraries" USING btree ("featured","ranking_score");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "libraries_adapter_idx" ON "app"."libraries" USING btree ("adapter");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "previews_type_library_idx" ON "app"."previews" USING btree ("component_type","library_slug");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "previews_library_idx" ON "app"."previews" USING btree ("library_slug");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "shortlists_clerk_user_idx" ON "app"."shortlists" USING btree ("clerk_user_id");
