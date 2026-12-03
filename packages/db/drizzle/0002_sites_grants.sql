-- Custom migration: access to the sites tables, following sql/001_least_privilege.sql.
-- Read-only for both Workers; content is written only by the publish job (DATABASE_URL).
-- Every role is checked first, so this is a no-op for roles a database doesn't have (a fresh
-- local database has none of them) and safe to run again.
REVOKE ALL ON "app"."sites", "app"."site_screens", "app"."site_parts" FROM PUBLIC;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON app.sites, app.site_screens, app.site_parts FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON app.sites, app.site_screens, app.site_parts FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kesai_web_rw') THEN
    EXECUTE 'GRANT SELECT ON app.sites, app.site_screens, app.site_parts TO kesai_web_rw';
    EXECUTE 'REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON app.sites, app.site_screens, app.site_parts FROM kesai_web_rw';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kesai_mcp_ro') THEN
    EXECUTE 'GRANT SELECT ON app.sites, app.site_screens, app.site_parts TO kesai_mcp_ro';
    EXECUTE 'REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON app.sites, app.site_screens, app.site_parts FROM kesai_mcp_ro';
  END IF;
END
$$;
