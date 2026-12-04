-- Custom migration: least-privilege grants for Auth.md agent registrations and bearer tokens.
-- `kesai_web_rw` registers, claims, and revokes; `kesai_mcp_ro` only verifies tokens (SELECT).
-- Every role is checked first so fresh/local databases without these roles remain no-ops.
REVOKE ALL ON "app"."agent_registrations", "app"."agent_tokens" FROM PUBLIC;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON app.agent_registrations, app.agent_tokens FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON app.agent_registrations, app.agent_tokens FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kesai_web_rw') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE ON app.agent_registrations, app.agent_tokens TO kesai_web_rw';
    EXECUTE 'REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON app.agent_registrations, app.agent_tokens FROM kesai_web_rw';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kesai_mcp_ro') THEN
    EXECUTE 'GRANT SELECT ON app.agent_registrations, app.agent_tokens TO kesai_mcp_ro';
    EXECUTE 'REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON app.agent_registrations, app.agent_tokens FROM kesai_mcp_ro';
  END IF;
END
$$;
