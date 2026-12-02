-- Least-privilege roles for Kesai Workers.
--
-- Run this in the Supabase SQL editor as postgres (or supabase_admin). It is idempotent.
-- It does not set passwords. After it succeeds, generate two passwords and run, in the
-- same editor (do not commit the passwords):
--
--   ALTER ROLE kesai_web_rw PASSWORD '<generated>';
--   ALTER ROLE kesai_mcp_ro PASSWORD '<generated>';
--
-- Then create one Hyperdrive config per role on the Supavisor *session* pooler (port 5432)
-- with explicit --origin-connection-limit values summing under Supabase's 15-slot cap (e.g.
-- 8 for kesai-web-rw + 5 for kesai-mcp-ro = 13 < 15) and caching enabled. Do not point
-- Hyperdrive at port 6543 (transaction mode hangs Hyperdrive's wire-level session handshake);
-- keep CI batch jobs on port 6543 (DATABASE_URL) so they never compete for session slots.
-- Commands are in docs/runbook.md.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kesai_web_rw') THEN
    CREATE ROLE kesai_web_rw
      LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOREPLICATION;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kesai_mcp_ro') THEN
    CREATE ROLE kesai_mcp_ro
      LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOREPLICATION;
  END IF;
END
$$;

REVOKE ALL ON SCHEMA app FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA app FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA app FROM anon';
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA app FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA app FROM authenticated';
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA app FROM authenticated';
  END IF;
END
$$;

ALTER DEFAULT PRIVILEGES IN SCHEMA app REVOKE ALL ON TABLES FROM PUBLIC;

GRANT CONNECT ON DATABASE postgres TO kesai_web_rw, kesai_mcp_ro;
GRANT USAGE ON SCHEMA app TO kesai_web_rw, kesai_mcp_ro;

-- Catalog reads for the website.
GRANT SELECT ON
  app.libraries,
  app.items,
  app.previews,
  app.compare_sets
TO kesai_web_rw;

-- The only tables the website writes.
GRANT SELECT, INSERT, UPDATE, DELETE ON
  app.shortlists,
  app.shortlist_items,
  app.submissions
TO kesai_web_rw;

-- Read-only catalog slice for the MCP server. No items, no submissions.
GRANT SELECT ON
  app.libraries,
  app.previews,
  app.compare_sets,
  app.shortlists,
  app.shortlist_items
TO kesai_mcp_ro;

REVOKE ALL ON app.items, app.submissions FROM kesai_mcp_ro;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON
  app.libraries,
  app.previews,
  app.compare_sets,
  app.shortlists,
  app.shortlist_items
FROM kesai_mcp_ro;

ALTER ROLE kesai_web_rw SET statement_timeout = '10s';
ALTER ROLE kesai_mcp_ro SET statement_timeout = '10s';

-- Fail the script if PostgREST roles can still see schema app.
DO $$
DECLARE
  grants integer;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    SELECT count(*) INTO grants
    FROM information_schema.role_table_grants
    WHERE grantee IN ('anon', 'authenticated')
      AND table_schema = 'app';
    IF grants <> 0 THEN
      RAISE EXCEPTION 'anon/authenticated still have % table grants on schema app', grants;
    END IF;
  END IF;
END
$$;
