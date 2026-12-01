# Part 01: Foundation

**Purpose:** a clean pnpm workspace that every other part builds on.

## Tasks
- [x] 01.1 **Keep awake:** create `.overnight/` and start `caffeinate` (see the orchestrator rule 6).
- [x] 01.2 **Workspace** (pnpm, Node 24 or newer; this Mac has Node 26 and pnpm 12):
  ```
  apps/site            Astro site
  apps/previews        preview builder (move the existing prototype here unchanged: template/, build.mjs, entries.json, site/)
  packages/registry    ingest scripts + generated data (curated.json already lives here)
  wordpress/           docker + plugins (Part 08)
  docs/specs/          these specs
  tests/               Playwright (Part 11)
  ```
  Root `package.json` scripts: `dev` (site), `build`, `previews:build`, `previews:serve`, `data:ingest`, `test:smoke`, `wp:up`, `wp:down`.
- [x] 01.3 **`site.config.ts`** at the repo root, the only place these live:
  - `SITE_NAME`: temporary name `"CompareComponents"` (renamed later; use it everywhere through config: logo wordmark, titles, OG images, copy)
  - `SITE_URL`: `http://localhost:4321`
  - `PREVIEW_ORIGIN`: `http://localhost:4401`
  - `WP_API_URL`: `http://localhost:8088`
  - `GITHUB_REPO`: `saisharan221/component-library`
- [x] 01.4 **`.gitignore`:** `node_modules`, `.work/`, `.cache/`, `apps/previews/dist/`, `.overnight/` (except `screens/` list files), `wordpress/data/`, Playwright output, `.env`. Commit `packages/registry/data/*.json` (JSON only).
- [x] 01.5 **`.env.example`:** `WP_ADMIN_USER`, `WP_ADMIN_PASSWORD`, `WP_READ_USER`, `WP_READ_APP_PASSWORD`, `GH_DISPATCH_TOKEN`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, names only. Create a local `.env` with generated dev values; it's gitignored.
- [x] 01.6 **Install Playwright Chromium** once.
- [x] 01.7 **Root `README.md`:** what this is, how to run each part, the ports.

## Acceptance
- `pnpm i` succeeds from a clean clone.
- `pnpm --filter previews build` still produces the 3 prototype previews.
- `git grep -n "localhost:43\|localhost:44\|localhost:80"` finds hits **only** in `site.config.ts`, `.env.example`, docs and tests.
