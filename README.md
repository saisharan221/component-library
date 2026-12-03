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

Available tools: `search_components`, `compare_components`, `get_component_source` (with attribution header), `list_libraries`, `get_library`, `get_shortlist` (public shortlists), for real product UI `get_site`, `find_components_like` (e.g. "components like Grafana's time range picker") and `find_references`, and the design workflow `get_design_playbook` + `check_design`.
Resources: `kesai://types`, `kesai://compare/{type}`, `kesai://component/{lib}/{item}`, `kesai://references/{pattern}`, `kesai://design/playbook`, `kesai://design/audit.js`.
Prompts: `pick_component`, `design_ui`.

### Design from real references, without AI slop

Ask your agent for a screen ("build the analytics dashboard, make it not look AI-generated") and the server's connect-time instructions send it through one workflow:

1. **`get_design_playbook({ pattern, mode })`** returns the steps: brief (who, the one job, density, mode, what only this product does) → references → specs with a reason for every value → real installable components → composition before polish → every state → screenshots at desktop, tablet and phone → check → fix. Style dials (density, expression, theme, shape) are set from the brief so results don't converge on one house look. `section: "tells"` returns the 30-pattern catalogue (eyebrows, dot separators, accent stripes, nested frames, icon tiles, purple gradients, the template landing/dashboard, the newer "tasteful AI" cream-and-serif default…), each with why it reads as generated, what to do instead and when it is fine.
2. **`find_references({ pattern, mode?, density?, theme? })`** returns real shipped screens for that pattern, picked to differ from each other (product, theme, density, type), each with an image, part crops, why-it-works notes, measured specs (type sizes, spacing, radius, accent count, palette) and matched installable components. The agent adopts specs from the references it chose. For patterns with no references yet it falls back to `get_site` / `find_components_like`.
3. The agent runs the audit script (`https://mcp.kesai.dev/design/audit.js`, dependency-free) on its rendered page in its own browser and passes the JSON to **`check_design`**, naming the references it used (`site/screen`). It returns `fix | incomplete | pass` with measured findings (≈50 checks: slop tells, task priority, readable sizes, contrast, focus, tap targets, tabular numbers, and drift from the committed specs, which fails, or else from the first reference's measured type scale, spacing, radius and accents, which only warns: a reference is a comparison, and its font is never a target). Each failure says what to fix, what that reference measured for the same thing, and which component type to compare; it also lists what is still unverified (viewports, themes, states, changed screens). Without a browser it accepts a self-report at lower confidence.

The playbook and checks live in `apps/mcp/src/design/`, references in `apps/mcp/src/references.ts` and `tools/sites/content`; edits ship to every connected agent when they merge (Deploy MCP). Calibration screens and the local check/benchmark CLI are in `tools/design/`.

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
