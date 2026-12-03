-- Screens as design references (find_references, /sites): screen patterns, mode, density,
-- measured themes and specs, reviewed "why it works" notes, and a reference status. Additive and
-- guarded, so it is safe to re-run; the table grants from 0002_sites_grants cover new columns.
ALTER TABLE "app"."site_screens" ADD COLUMN IF NOT EXISTS "patterns" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."site_screens" ADD COLUMN IF NOT EXISTS "mode" text;--> statement-breakpoint
ALTER TABLE "app"."site_screens" ADD COLUMN IF NOT EXISTS "density" text;--> statement-breakpoint
ALTER TABLE "app"."site_screens" ADD COLUMN IF NOT EXISTS "themes" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."site_screens" ADD COLUMN IF NOT EXISTS "why" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."site_screens" ADD COLUMN IF NOT EXISTS "specs" jsonb;--> statement-breakpoint
ALTER TABLE "app"."site_screens" ADD COLUMN IF NOT EXISTS "reference_status" text DEFAULT 'draft' NOT NULL;