# Contributing to Kesai

Thanks for contributing to Kesai! Every improvement — from adding a component library to tightening preview builds or MCP tools — helps developers evaluate open-source UI components faster.

## Development Setup

1. Install [Bun](https://bun.sh) (`1.4.5+`).
2. Fork and clone the repository:

   ```bash
   git clone https://github.com/<your-username>/component-library.git
   cd component-library
   bun install
   cp .env.example .env
   ```
3. Start the web app:

   ```bash
   bun run dev
   ```

## Before Opening a Pull Request

Run the full verification suite and make sure all checks pass cleanly:

```bash
bun run lint
bun run typecheck
bun run test
bun run build
```

If you modified `apps/mcp` database queries and have a local Postgres instance running with the `app` schema pushed, also run the live DB test suite:

```bash
MCP_TEST_DATABASE_URL="postgres://postgres:postgres@127.0.0.1:5439/kesai" bun --filter @cc/mcp test
```

## Adding a UI Component Library

1. Open a [Library Submission issue](https://github.com/saisharan221/component-library/issues/new?template=add_library.yml) or edit `tools/registry/data/curated.json` directly in a PR.
2. Include the library name, homepage, repository URL, framework, adapter (`registry`, `npm`, `html`, `source`, or `index-only`), and SPDX licence.
3. Verify ingestion locally without touching production data:

   ```bash
   bun run registry:ingest -- --dry-run --only=<your-slug>
   ```
4. If the library needs custom demo props or build overrides for live previews, add an override file under `tools/previews/overrides/<slug>.json`.

## Architecture & Safety Guidelines

- **Database schema isolation:** All Drizzle tables live in the `app` Postgres schema (`packages/db/src/schema.ts`), never `public`. Always use per-request `withDbClient()` (`prepare: false`) in Cloudflare Workers code.
- **Preview isolation:** Live component previews execute third-party code on a separate origin (`PREVIEW_ORIGIN`, sandboxed iframes). Never embed untrusted component bundles on the main `kesai.dev` origin, and never pass secrets into `tools/previews` build jobs.
- **Upstream attribution:** Never strip upstream licences or credit headers (`@cc/core` `bundleSource`) when returning component source in the web app or MCP server.
- **No secrets in git:** Never commit `.env`, `.dev.vars`, API tokens, or database credentials.

## Code Style

Formatting and linting are enforced by [Biome](https://biomejs.dev) (`biome.json`). Run `bun run lint:fix` before committing.
