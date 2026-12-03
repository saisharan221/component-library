-- Sites (/sites): teardowns of real product UI. Creates app.sites, app.site_screens and
-- app.site_parts and grants read access to the Worker roles.
--
-- Run once in the Supabase SQL editor as postgres (or `psql "$DIRECT_DATABASE_URL" -f ...`). It is
-- idempotent and only adds: it never drops or rewrites existing tables. It matches
-- packages/db/src/sites-schema.ts exactly, so a later `bun run db:push` finds nothing to change
-- for these tables. Run 001_least_privilege.sql first if the roles do not exist yet.

BEGIN;

CREATE TABLE IF NOT EXISTS app.sites (
  slug text PRIMARY KEY NOT NULL,
  name text NOT NULL,
  url text NOT NULL,
  category text NOT NULL,
  summary text NOT NULL,
  oss_alternative_to text,
  capture_method text DEFAULT 'public' NOT NULL,
  built_with jsonb DEFAULT '[]'::jsonb NOT NULL,
  position integer DEFAULT 0 NOT NULL,
  hero text,
  logo jsonb,
  archived boolean DEFAULT false NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS app.site_screens (
  id text PRIMARY KEY NOT NULL,
  site_slug text NOT NULL,
  slug text NOT NULL,
  title text NOT NULL,
  position integer DEFAULT 0 NOT NULL,
  image_light text NOT NULL,
  image_dark text,
  image_phone text,
  thumb text NOT NULL,
  width integer NOT NULL,
  height integer NOT NULL,
  phone_width integer,
  phone_height integer,
  captured_at timestamp with time zone NOT NULL,
  source_url text NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT site_screens_site_slug_sites_slug_fk FOREIGN KEY (site_slug)
    REFERENCES app.sites (slug) ON DELETE CASCADE ON UPDATE NO ACTION
);

CREATE TABLE IF NOT EXISTS app.site_parts (
  id text PRIMARY KEY NOT NULL,
  screen_id text NOT NULL,
  site_slug text NOT NULL,
  slug text NOT NULL,
  label text NOT NULL,
  component_type text NOT NULL,
  position integer DEFAULT 0 NOT NULL,
  box jsonb NOT NULL,
  box_phone jsonb,
  crop jsonb,
  built_with text,
  built_with_name text,
  built_with_url text,
  built_with_note text,
  notes text,
  matches jsonb DEFAULT '[]'::jsonb NOT NULL,
  status text DEFAULT 'draft' NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT site_parts_screen_id_site_screens_id_fk FOREIGN KEY (screen_id)
    REFERENCES app.site_screens (id) ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT site_parts_site_slug_sites_slug_fk FOREIGN KEY (site_slug)
    REFERENCES app.sites (slug) ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT site_parts_built_with_source CHECK (
    built_with IS NULL OR built_with = 'own' OR built_with_url IS NOT NULL
  )
);

-- Added after the first draft of this file; harmless when the column already exists.
ALTER TABLE app.site_parts ADD COLUMN IF NOT EXISTS crop jsonb;
ALTER TABLE app.sites ADD COLUMN IF NOT EXISTS hero text;
ALTER TABLE app.sites ADD COLUMN IF NOT EXISTS logo jsonb;

CREATE INDEX IF NOT EXISTS sites_category_idx ON app.sites USING btree (category);
CREATE INDEX IF NOT EXISTS site_screens_site_idx ON app.site_screens USING btree (site_slug, position);
CREATE INDEX IF NOT EXISTS site_parts_screen_idx ON app.site_parts USING btree (screen_id, position);
CREATE INDEX IF NOT EXISTS site_parts_type_status_idx
  ON app.site_parts USING btree (component_type, status);

REVOKE ALL ON app.sites, app.site_screens, app.site_parts FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON app.sites, app.site_screens, app.site_parts FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON app.sites, app.site_screens, app.site_parts FROM authenticated';
  END IF;
  -- Read-only for both Workers. Content is written only by the publish job (DATABASE_URL).
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kesai_web_rw') THEN
    EXECUTE 'GRANT SELECT ON app.sites, app.site_screens, app.site_parts TO kesai_web_rw';
    EXECUTE 'REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER '
      'ON app.sites, app.site_screens, app.site_parts FROM kesai_web_rw';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kesai_mcp_ro') THEN
    EXECUTE 'GRANT SELECT ON app.sites, app.site_screens, app.site_parts TO kesai_mcp_ro';
    EXECUTE 'REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER '
      'ON app.sites, app.site_screens, app.site_parts FROM kesai_mcp_ro';
  END IF;
END
$$;

COMMIT;
