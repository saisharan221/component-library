# Kesai

**Compare open-source UI components side by side — live, measured, and credited.**

[kesai.dev](https://kesai.dev) indexes 600+ open-source UI component libraries and registries, renders isolated live previews for every previewable component, measures bundle size (gzip KB), headless primitives (Radix UI, React Aria, Ark UI, Base UI), engines, licences, and install commands, and exposes the entire catalog to AI coding agents over a remote MCP server.

---

## Use Kesai from AI Agents (MCP)

Kesai ships a public, read-only, stateless Streamable HTTP MCP server at **`https://mcp.kesai.dev/mcp`**.

**Claude Code:**

```bash
claude mcp add --transport http kesai https://mcp.kesai.dev/mcp
```

**Cursor / Claude Desktop / MCP JSON:**

```json
{
  "mcpServers": {
    "kesai": {
      "type": "http",
      "url": "https://mcp.kesai.dev/mcp"
    }
  }
}
```

Available tools: `search_components`, `compare_components`, `get_component_source` (with attribution header), `list_libraries`, `get_library`, `get_shortlist` (public shortlists), and for real product UI `get_site`, `find_components_like` (e.g. "components like Grafana's time range picker") and `find_references` (diverse real screens for a pattern such as `dashboard` or `settings`, with why-it-works notes, measured specs and matched components).
Resources: `kesai://types`, `kesai://compare/{type}`, `kesai://component/{lib}/{item}`.
Prompt: `pick_component`.

---

## Tech Stack

| Layer                       | Technology                                                                                                 |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Monorepo                    | [Bun](https://bun.sh) workspaces + catalog, [Turborepo](https://turbo.build), [Biome](https://biomejs.dev) |
| Web app (`apps/web`)        | [TanStack Start](https://tanstack.com/start) (SSR) on Cloudflare Workers, Tailwind CSS 4, Motion           |
| MCP server (`apps/mcp`)     | Hono + `@modelcontextprotocol/sdk` (stateless Streamable HTTP) on Cloudflare Workers                       |
| Database (`packages/db`)    | Supabase Postgres via [Drizzle ORM](https://orm.drizzle.team) (`app` schema) + Cloudflare Hyperdrive       |
| Previews (`tools/previews`) | Isolated Vite + Playwright Chromium builds uploaded to Cloudflare R2 (`previews.kesai.dev`)                |
| Auth                        | [Clerk](https://clerk.com) (optional — runs locally and publicly without keys)                             |

## Repository Layout

```text
apps/
  web/                @cc/web            TanStack Start web app (kesai.dev)
  mcp/                @cc/mcp            Remote Streamable HTTP MCP server (mcp.kesai.dev)
packages/
  config/             @cc/config         Zod-validated env and public site config
  core/               @cc/core           Taxonomy, licence classifier, source credit bundler
  db/                 @cc/db             Drizzle schema (`app` schema) + per-request Postgres client
  ui/                 @cc/ui             Blue-hour Tailwind 4 design tokens, icons, UI primitives
  tsconfig/           @cc/tsconfig       Shared TypeScript configs
tools/
  registry/           @cc/registry-tool  Registry ingest, GitHub metadata/licences, logos, compare sets
  previews/           @cc/previews-tool  Isolated preview bundler, thumbnails, R2 upload, DB sync
  sites/              @cc/sites-tool     /sites teardowns: capture, review content, matching, R2 + DB publish
```

## Quick Start

Everything in `.env` is optional for exploring the UI locally.

```bash
git clone https://github.com/saisharan221/component-library.git
cd component-library
bun install
cp .env.example .env
bun run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Running with a Local Database

```bash
# Start a throwaway Postgres container
docker run --name kesai-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=kesai -p 5439:5432 -d postgres:17

# Point .env and apps/web/.dev.vars to it
export DATABASE_URL="postgres://postgres:postgres@127.0.0.1:5439/kesai"
export DIRECT_DATABASE_URL="$DATABASE_URL"

# Create the isolated `app` schema (Drizzle migrations) and ingest a library subset
bun run db:migrate
bun run registry:ingest -- --only=shadcn,magicui,mui
```

### Common Commands

| Command                             | What it does                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------ |
| `bun run dev`                       | Run dev servers across workspaces via Turborepo                                      |
| `bun run lint`                      | Biome lint + format check (`bun run lint:fix` to auto-fix)                           |
| `bun run typecheck`                 | TypeScript typecheck across all 9 workspace packages                                 |
| `bun run test`                      | Run unit tests across workspaces (`MCP_TEST_DATABASE_URL=...` enables live DB tests) |
| `bun run build`                     | Production builds (`@cc/web` Vite/Workers bundle + `@cc/mcp` wrangler dry-run)       |
| `bun run db:push`                   | Push `packages/db/src/schema.ts` to a scratch database (never production)            |
| `bun run db:generate`               | Generate Drizzle SQL migrations                                                      |
| `bun run db:migrate`                | Apply the migrations in `packages/db/drizzle` (uses `DIRECT_DATABASE_URL`)           |
| `bun run registry:ingest`           | Ingest libraries & items into `@cc/db` (`--dry-run`, `--only=slug1,slug2`)           |
| `bun run previews:build`            | Build isolated component previews and thumbnails (`--only`, `--adapters`)            |
| `bun --filter @cc/sites-tool check` | Validate the reviewed `/sites` content (see `tools/sites/README.md`)                 |

### Self-Hosting Notes

To deploy your own instance on Cloudflare Workers:

1. Create a Postgres database (e.g. Supabase) and create the `app` schema with `bun run db:migrate`.
2. Create a Cloudflare R2 bucket for isolated previews and a Cloudflare Hyperdrive config pointing at your Postgres Session Pooler (port 5432).
3. Update `routes`, `hyperdrive`, `r2_buckets`, and `vars` in `apps/web/wrangler.jsonc` and `apps/mcp/wrangler.jsonc` to match your domain and Cloudflare resource IDs.
4. Deploy with `bun --filter @cc/web deploy` and `bun --filter @cc/mcp deploy`.

## Contributing

Contributions are welcome — whether fixing bugs, improving comparison metrics, adding a new UI component library, or expanding MCP tools. See [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md).

To report a security issue, please follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Licence

[MIT](LICENSE) © Kesai Contributors. Indexed component source code remains under each upstream library's own licence and is always served with upstream attribution headers.
