# Contributing to Kesai

Thanks for contributing to **Kesai**! Every improvement — from adding an open-source UI library to tightening preview builds, expanding `/sites` teardowns, or sharpening MCP tools — helps developers and coding agents choose better components faster.

## Development Setup

1. Install [Bun](https://bun.sh) (`1.4.5+`).
2. Fork and clone the repository:

   ```bash
   git clone https://github.com/<your-username>/kesai.git
   cd kesai
   bun install
   cp .env.example .env
   ```

3. Start the local dev server:

   ```bash
   bun run dev
   ```

## Before Opening a Pull Request

Run the full verification suite and confirm everything passes cleanly:

```bash
bun run lint
bun run db:check
bun run typecheck
bun run test
bun run build
```

If you modified `apps/mcp` database queries and have a local Postgres instance running with the `app` schema migrated, also run the live DB test suite:

```bash
MCP_TEST_DATABASE_URL="postgres://postgres:postgres@127.0.0.1:5439/kesai" bun --filter @cc/mcp test
```

## Database Migrations

Never run `db:push` against staging or production. When changing `packages/db/src/schema.ts`:

```bash
bun run db:generate   # generates a SQL migration in packages/db/drizzle/
bun run db:migrate    # applies pending migrations against DIRECT_DATABASE_URL
bun run db:check      # verifies the Drizzle journal and schema match
```

CI runs `migrations` against a fresh Postgres 17 container and fails if `db:generate` leaves uncommitted drift.

## Adding a UI Component Library

1. Open a [Library Submission issue](https://github.com/saisharan221/kesai/issues/new?template=add_library.yml) or edit `tools/registry/data/curated.json` directly in a PR.
2. Include the library name, homepage, repository URL, framework, adapter (`registry`, `npm`, `html`, `source`, or `index-only`), and SPDX licence.
3. Verify ingestion locally without touching production data:

   ```bash
   bun run registry:ingest -- --dry-run --only=<your-slug>
   ```

4. If the library needs custom demo props or build overrides for live previews, add an override file under `tools/previews/overrides/<slug>.json`.

## Architecture & Security Guidelines

- **Database schema isolation:** All Drizzle tables live in the `app` Postgres schema (`packages/db/src/schema.ts`), never `public`. Always use per-request `withDbClient()` (`prepare: false`) in Cloudflare Workers code.
- **Preview sandbox isolation:** Live component previews execute third-party code on a separate origin (`PREVIEW_ORIGIN`, sandboxed iframes). Never embed untrusted component bundles on `kesai.dev`, and never pass secrets into `tools/previews` build jobs.
- **Upstream attribution:** Never strip upstream licences or credit headers (`@cc/core` `bundleSource`) when returning component source in the web app or MCP server.
- **No secrets in git:** Never commit `.env`, `.dev.vars`, API tokens, or database credentials.

## Code Style & Commit Messages

- Formatting and linting are enforced by [Biome](https://biomejs.dev) (`biome.json`). Run `bun run lint:fix` before committing.
- Prefer [Conventional Commits](https://www.conventionalcommits.org/) (`feat(web): ...`, `fix(mcp): ...`, `chore(ci): ...`) so history and release notes stay scannable.
