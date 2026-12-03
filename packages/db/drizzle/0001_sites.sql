-- Sites (/sites teardowns): sites, their screens, and the parts on each screen. Guarded like the
-- baseline, so it is safe on a database where an earlier draft of these tables was applied by hand.
CREATE TABLE IF NOT EXISTS "app"."site_parts" (
	"id" text PRIMARY KEY NOT NULL,
	"screen_id" text NOT NULL,
	"site_slug" text NOT NULL,
	"slug" text NOT NULL,
	"label" text NOT NULL,
	"component_type" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"box" jsonb NOT NULL,
	"box_phone" jsonb,
	"crop" jsonb,
	"built_with" text,
	"built_with_name" text,
	"built_with_url" text,
	"built_with_note" text,
	"notes" text,
	"matches" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_parts_built_with_source" CHECK ("app"."site_parts"."built_with" is null or "app"."site_parts"."built_with" = 'own' or "app"."site_parts"."built_with_url" is not null)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app"."site_screens" (
	"id" text PRIMARY KEY NOT NULL,
	"site_slug" text NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"image_light" text NOT NULL,
	"image_dark" text,
	"image_phone" text,
	"thumb" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"phone_width" integer,
	"phone_height" integer,
	"captured_at" timestamp with time zone NOT NULL,
	"source_url" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app"."sites" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"url" text NOT NULL,
	"category" text NOT NULL,
	"summary" text NOT NULL,
	"oss_alternative_to" text,
	"capture_method" text DEFAULT 'public' NOT NULL,
	"built_with" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"hero" text,
	"logo" jsonb,
	"archived" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "app"."site_parts" ADD CONSTRAINT "site_parts_screen_id_site_screens_id_fk" FOREIGN KEY ("screen_id") REFERENCES "app"."site_screens"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "app"."site_parts" ADD CONSTRAINT "site_parts_site_slug_sites_slug_fk" FOREIGN KEY ("site_slug") REFERENCES "app"."sites"("slug") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "app"."site_screens" ADD CONSTRAINT "site_screens_site_slug_sites_slug_fk" FOREIGN KEY ("site_slug") REFERENCES "app"."sites"("slug") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "site_parts_screen_idx" ON "app"."site_parts" USING btree ("screen_id","position");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "site_parts_type_status_idx" ON "app"."site_parts" USING btree ("component_type","status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "site_screens_site_idx" ON "app"."site_screens" USING btree ("site_slug","position");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sites_category_idx" ON "app"."sites" USING btree ("category");--> statement-breakpoint
-- Columns added after the first hand-applied draft of these tables (no-ops on a fresh database).
ALTER TABLE "app"."site_parts" ADD COLUMN IF NOT EXISTS "crop" jsonb;--> statement-breakpoint
ALTER TABLE "app"."sites" ADD COLUMN IF NOT EXISTS "hero" text;--> statement-breakpoint
ALTER TABLE "app"."sites" ADD COLUMN IF NOT EXISTS "logo" jsonb;
