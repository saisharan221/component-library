<div align="center">

<a href="https://kesai.dev">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/banner-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/assets/banner-light.svg" />
    <img alt="Kesai — Compare open-source UI components side by side" src="./docs/assets/banner-dark.svg" width="880" />
  </picture>
</a>

<br />

<p>
  <a href="https://github.com/saisharan221/kesai/actions/workflows/ci.yml">
    <img alt="CI" src="https://img.shields.io/github/actions/workflow/status/saisharan221/kesai/ci.yml?branch=main&label=CI&style=flat-square&logo=githubactions&logoColor=white" />
  </a>
  <a href="https://github.com/saisharan221/kesai/actions/workflows/codeql.yml">
    <img alt="CodeQL" src="https://img.shields.io/github/actions/workflow/status/saisharan221/kesai/codeql.yml?branch=main&label=CodeQL&style=flat-square&logo=github&logoColor=white" />
  </a>
  <a href="https://securityscorecards.dev/viewer/?uri=github.com/saisharan221/kesai">
    <img alt="OpenSSF Scorecard" src="https://api.securityscorecards.dev/projects/github.com/saisharan221/kesai/badge?style=flat-square" />
  </a>
  <a href="https://github.com/saisharan221/kesai/actions/workflows/uptime.yml">
    <img alt="Uptime" src="https://img.shields.io/github/actions/workflow/status/saisharan221/kesai/uptime.yml?branch=main&label=Uptime&style=flat-square" />
  </a>
  <a href="https://mcp.kesai.dev/mcp">
    <img alt="Remote MCP" src="https://img.shields.io/badge/MCP-mcp.kesai.dev-3559e6?style=flat-square" />
  </a>
  <a href="./LICENSE">
    <img alt="MIT Licence" src="https://img.shields.io/badge/licence-MIT-22c55e?style=flat-square" />
  </a>
</p>

<p>
  <a href="https://kesai.dev"><strong>kesai.dev</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://kesai.dev/compare">Compare Components</a>
  &nbsp;&middot;&nbsp;
  <a href="https://kesai.dev/sites">Sites Teardowns</a>
  &nbsp;&middot;&nbsp;
  <a href="https://kesai.dev/auth.md">MCP Auth Guide</a>
  &nbsp;&middot;&nbsp;
  <a href="https://kesai.dev/about/methodology">Methodology</a>
  &nbsp;&middot;&nbsp;
  <a href="./SECURITY.md">Security</a>
</p>

<br />

<a href="https://kesai.dev">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/hero-dark.webp" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/assets/hero-light.webp" />
    <img alt="Kesai landing page showing live component preview wall and MCP connect bar" src="./docs/assets/hero-dark.webp" width="100%" />
  </picture>
</a>

</div>

<br />

**[kesai.dev](https://kesai.dev)** indexes **600+ open-source UI component libraries and registries**, builds **1,500+ isolated live previews**, measures gzipped bundle cost, accessible headless primitives, licences, and install commands, and exposes the entire catalog — plus real product UI teardowns and an anti-slop design checker — to AI coding agents over a hosted **Streamable HTTP MCP server**.

---

## Why Kesai

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Live Side-by-Side Comparisons</h3>
      <p>Compare 40+ component types (<code>date-picker</code>, <code>dialog</code>, <code>command-menu</code>, <code>chart</code>, <code>table</code>…) live in desktop, phone, light, and dark modes — with measured gzip KB, underlying primitive (Radix UI, Base UI, React Aria, Ark UI), licence, and copyable install commands.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Real Product UI Teardowns (<code>/sites</code>)</h3>
      <p>Inspect real shipped product screens part by part (Grafana, Linear, Stripe, and more) with evidence-backed stack notes, measured typography/spacing specs, and the closest open-source components you can install.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Remote MCP + Anti-Slop Design Loop</h3>
      <p>Connect Claude Code, Cursor, VS Code, or Codex to <code>https://mcp.kesai.dev/mcp</code>. Agents pull real UI references (<code>find_references</code>), install measured components, and score their rendered DOM against 50+ checks (<code>check_design</code>).</p>
    </td>
    <td width="50%" valign="top">
      <h3>Sandboxed &amp; Credited by Default</h3>
      <p>Third-party component previews build in credential-free CI jobs and execute on an isolated origin (<code>previews.kesai.dev</code>). Every copied file carries upstream author and licence attribution headers automatically.</p>
    </td>
  </tr>
</table>

<div align="center">
  <a href="https://kesai.dev/compare/date-picker">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/compare-dark.webp" />
      <source media="(prefers-color-scheme: light)" srcset="./docs/assets/compare-light.webp" />
      <img alt="Kesai side-by-side Date Picker comparison across open-source UI libraries" src="./docs/assets/compare-dark.webp" width="100%" />
    </picture>
  </a>
</div>

---

## Connect Your AI Agent (Remote MCP)

Kesai runs a stateless **Streamable HTTP MCP server** at **`https://mcp.kesai.dev/mcp`** with free Clerk OAuth 2.1 sign-in (no API key to manage — see [`kesai.dev/auth.md`](https://kesai.dev/auth.md)).

```bash
claude mcp add --transport http kesai https://mcp.kesai.dev/mcp
```

<details>
<summary><strong>Other clients (Cursor, VS Code, Codex, raw MCP JSON)</strong></summary>

<br />

**Cursor / Claude Desktop / Windsurf (`mcp.json`):**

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

**Codex CLI:**

```bash
codex mcp add kesai --url https://mcp.kesai.dev/mcp
```

**VS Code (`.vscode/mcp.json`):**

```json
{
  "servers": {
    "kesai": {
      "type": "http",
      "url": "https://mcp.kesai.dev/mcp"
    }
  }
}
```

</details>

### MCP Tools, Resources & Prompts

| Tool                                | Purpose                                                                                                                                             |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `compare_components`                | Compare measured implementations of a component type (`dialog`, `date-picker`, `chart`, etc.) by gzip KB, primitive, licence, and install command   |
| `search_components`                 | Full-text search across measured previews and indexed libraries with `maxSizeKb` and `licenceClass` filters                                         |
| `get_component_source`              | Fetch full TSX/CSS source files with required upstream author and licence attribution headers (`bundled`, `files`, or `both`)                       |
| `list_libraries` / `get_library`    | Browse 600+ indexed UI libraries by framework, licence, and preview coverage, or inspect one library's inventory                                    |
| `get_shortlist`                     | Load a shared Kesai shortlist by share code                                                                                                         |
| `get_site` / `find_components_like` | Inspect real product UI teardowns on `/sites` and find installable open-source matches (e.g. Grafana's time range picker)                           |
| `find_references`                   | Pull diverse real shipped screens for a screen pattern with images, part crops, why-it-works notes, and measured specs                              |
| `get_design_playbook`               | Anti-slop UI workflow: brief → real references → committed specs → real components → states → audit                                                 |
| `check_design`                      | Score a rendered page (via dependency-free `https://mcp.kesai.dev/design/audit.js`) across ~50 slop, accessibility, contrast, and spec-drift checks |

- **Resources:** `kesai://types` · `kesai://compare/{type}` · `kesai://component/{lib}/{item}` · `kesai://references/{pattern}` · `kesai://design/playbook` · `kesai://design/audit.js`
- **Prompts:** `pick_component` · `design_ui`

<details>
<summary><strong>How the anti-slop design workflow works</strong></summary>

1. **`get_design_playbook({ pattern, mode })`** guides the agent from brief → references → committed specs (with a reason for each value) → real installable components → composition before polish → every state → desktop/tablet/phone verification. `section: "tells"` exposes the 30-pattern AI-slop catalogue.
2. **`find_references({ pattern, mode?, density?, theme? })`** returns real shipped screens picked for diversity (product, theme, density), with part crops, measured type/spacing/radius/accent specs, and installable component matches.
3. **`check_design`** evaluates the browser output of `https://mcp.kesai.dev/design/audit.js` against the chosen reference and committed specs, returning `fix | incomplete | pass` with concrete findings and component-swap pointers.

The playbook and checks live in [`apps/mcp/src/design/`](apps/mcp/src/design/), references in [`apps/mcp/src/references.ts`](apps/mcp/src/references.ts) and [`tools/sites/content/`](tools/sites/content/), and calibration benchmarks in [`tools/design/`](tools/design/).

</details>

---

## Architecture & Security

```mermaid
flowchart LR
  User["Browser / AI Agent"] -->|HTTPS + CSP| Web["apps/web\nTanStack Start Worker\n(kesai.dev)"]
  User -->|Streamable HTTP\nOAuth 2.1| MCP["apps/mcp\nHono MCP Worker\n(mcp.kesai.dev)"]
  User -.->|Sandboxed iframe| Previews["Cloudflare R2\nIsolated Preview Origin\n(previews.kesai.dev)"]

  Web -->|Hyperdrive\napp schema| DB[("Supabase Postgres\n(Drizzle ORM)")]
  MCP -->|Hyperdrive\napp schema| DB
  MCP -->|Origin-pinned\nbyte-capped fetch| Previews

  CI["GitHub Actions\nCredential-free Preview Build"] -->|Static bundles\n& thumbnails| Previews
  CI -->|Metadata & metrics| DB
```

### Security & Trust Boundaries

- **Origin-isolated preview sandbox:** Third-party component code builds inside credential-free CI jobs ([`.github/workflows/build-previews.yml`](.github/workflows/build-previews.yml)) and executes exclusively on `https://previews.kesai.dev` inside sandboxed iframes — never on `kesai.dev`.
- **Hardened MCP surface:** Clerk OAuth 2.1 RS256 JWKS verification, strict `Origin` header validation (`403` on disallowed origins), per-IP rate limiting before body buffering, `256 KiB` body limit, and redirect-disabled, origin-pinned source fetches.
- **Database isolation:** Every table lives in the private `app` Postgres schema (never `public`) with least-privilege SQL grants and CI-verified idempotent Drizzle migrations.
- **Automated supply-chain checks:** CodeQL (`security-extended`), Dependency Review (high-severity + copyleft licence gate), OpenSSF Scorecard, Dependabot, and GitHub Secret Scanning with Push Protection.

See [**SECURITY.md**](SECURITY.md) for our vulnerability disclosure policy and safe harbour.

---

## Tech Stack

| Layer                       | Technology                                                                                                 |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Monorepo & tooling          | [Bun](https://bun.sh) workspaces + catalog, [Turborepo](https://turbo.build), [Biome](https://biomejs.dev) |
| Web app (`apps/web`)        | [TanStack Start](https://tanstack.com/start) (SSR) on Cloudflare Workers, Tailwind CSS 4, Motion           |
| MCP server (`apps/mcp`)     | [Hono](https://hono.dev) + `@modelcontextprotocol/sdk` (Streamable HTTP) on Cloudflare Workers             |
| Database (`packages/db`)    | Supabase Postgres via [Drizzle ORM](https://orm.drizzle.team) (`app` schema) + Cloudflare Hyperdrive       |
| Previews (`tools/previews`) | Isolated Vite + Playwright Chromium builds hosted on Cloudflare R2 (`previews.kesai.dev`)                  |
| Auth                        | [Clerk](https://clerk.com) OAuth 2.1 (optional — runs locally without keys)                                |

## Repository Layout

```text
apps/
  web/                @cc/web            TanStack Start web app (kesai.dev)
  mcp/                @cc/mcp            Remote Streamable HTTP MCP server (mcp.kesai.dev)
packages/
  config/             @cc/config         Zod-validated env and public site config
  core/               @cc/core           Taxonomy, licence classifier, source credit bundler
  db/                 @cc/db             Drizzle schema (`app` schema), SQL migrations, Postgres client
  ui/                 @cc/ui             Blue-hour Tailwind 4 design tokens, icons, UI primitives
  tsconfig/           @cc/tsconfig       Shared TypeScript configs
tools/
  registry/           @cc/registry-tool  Registry ingest, GitHub metadata/licences, logos, compare sets
  previews/           @cc/previews-tool  Isolated preview bundler, thumbnails, R2 upload, DB sync
  sites/              @cc/sites-tool     /sites teardowns: capture, review content, matching, R2 + DB publish
  design/             @cc/design-tool    Design playbook calibration screens and local benchmark CLI
```

---

## Quick Start

Everything in `.env` is optional for exploring the UI locally.

```bash
git clone https://github.com/saisharan221/kesai.git
cd kesai
bun install
cp .env.example .env
bun run dev
```

Open **[http://localhost:3000](http://localhost:3000)**.

<details>
<summary><strong>Running with a local Postgres database</strong></summary>

```bash
# Start a throwaway Postgres 17 container
docker run --name kesai-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=kesai -p 5439:5432 -d postgres:17

# Point .env and apps/web/.dev.vars to it
export DATABASE_URL="postgres://postgres:postgres@127.0.0.1:5439/kesai"
export DIRECT_DATABASE_URL="$DATABASE_URL"

# Apply Drizzle migrations (`app` schema) and ingest a library subset
bun run db:migrate
bun run registry:ingest -- --only=shadcn,magicui,mui
```

</details>

### Common Commands

| Command                             | Description                                                                               |
| ----------------------------------- | ----------------------------------------------------------------------------------------- |
| `bun run dev`                       | Run dev servers across workspaces via Turborepo                                           |
| `bun run lint`                      | Biome lint + format check (`bun run lint:fix` to auto-fix)                                |
| `bun run db:check`                  | Verify Drizzle SQL migrations match `packages/db/src/schema.ts`                           |
| `bun run typecheck`                 | TypeScript typecheck across all workspace packages                                        |
| `bun run test`                      | Run unit tests (`MCP_TEST_DATABASE_URL=...` enables live DB tests)                        |
| `bun run build`                     | Production builds (`@cc/web` Workers bundle + `@cc/mcp` wrangler dry-run)                 |
| `bun run db:generate`               | Generate a new SQL migration under `packages/db/drizzle/`                                 |
| `bun run db:migrate`                | Apply pending SQL migrations (uses `DIRECT_DATABASE_URL`)                                 |
| `bun run registry:ingest`           | Ingest libraries & items into `@cc/db` (`--dry-run`, `--only=slug1,slug2`)                |
| `bun run previews:build`            | Build isolated component previews and thumbnails (`--only`, `--adapters`)                 |
| `bun --filter @cc/sites-tool check` | Validate reviewed `/sites` content (see [`tools/sites/README.md`](tools/sites/README.md)) |

<details>
<summary><strong>Self-hosting on Cloudflare Workers</strong></summary>

1. Provision a Postgres database (e.g. Supabase) and apply migrations with `bun run db:migrate`.
2. Create a Cloudflare R2 bucket for isolated previews and a Cloudflare Hyperdrive config pointing at your Postgres Session Pooler (port `5432`).
3. Update `routes`, `hyperdrive`, `r2_buckets`, and `vars` in [`apps/web/wrangler.jsonc`](apps/web/wrangler.jsonc) and [`apps/mcp/wrangler.jsonc`](apps/mcp/wrangler.jsonc) for your domain and Cloudflare IDs.
4. Deploy with `bun --filter @cc/web deploy` and `bun --filter @cc/mcp deploy`. See [`docs/runbook.md`](docs/runbook.md) for the full operational runbook.

</details>

---

## Contributing & Community

Contributions are welcome — from submitting open-source UI libraries and preview overrides to tightening comparison metrics, adding `/sites` teardowns, or improving MCP tools.

- [**Contributing Guide**](CONTRIBUTING.md) — setup, migration workflow, library submissions, and commit conventions
- [**Support**](SUPPORT.md) — documentation, issue forms, and where to get help
- [**Security Policy**](SECURITY.md) — private vulnerability reporting and trust boundaries
- [**Code of Conduct**](CODE_OF_CONDUCT.md) — Contributor Covenant 2.1

## Licence

[MIT](LICENSE) &copy; Kesai Contributors. Indexed component source code remains under each upstream library's own licence and is always served with upstream attribution headers.
