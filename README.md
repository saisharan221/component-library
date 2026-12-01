# CompareComponents (temporary name)

Every component, compared side by side across libraries. Live previews of real open-source UI libraries, isolated per library, with credit and licence on every view.

The name, URLs and origins live in [`site.config.ts`](site.config.ts). Nothing else hard-codes them.

## Layout
| Path | What |
|---|---|
| `apps/site` | Astro site (static), React islands for compare, search and shortlist |
| `apps/previews` | Preview builder: one Vite project per library, one HTML page per component |
| `packages/registry` | Ingest scripts and generated data (`data/*.json`) |
| `wordpress` | Local headless WordPress (Docker) and our must-use plugin |
| `tests` | Playwright smoke tests |
| `docs/specs` | The build specs |

## Run it
Node 24+ and pnpm.

```sh
pnpm i
pnpm data:ingest        # index libraries into packages/registry/data
pnpm previews:build     # build previews (resumable, takes hours)
pnpm previews:serve     # previews on :4401
pnpm dev                # site on :4321
pnpm wp:up              # WordPress on :8088 (Docker); pnpm wp:down to stop
pnpm test:smoke         # Playwright smoke tests
```

## Data and previews, in more detail
| Command | What it does |
|---|---|
| `pnpm data:ingest` | Index shadcn's registry directory plus `packages/registry/curated.json` and `expansion.json`; licences via `gh`; writes `packages/registry/data/` (cached in `.cache/`, warm rerun ~25 s) |
| `pnpm --filter registry logos` | Fetch each library's own icon from its homepage into `data/logos/` (no generated stand-ins) |
| `pnpm --filter registry compare` | Build `data/compare.json` from the preview manifest |
| `pnpm previews:build` | Resumable pipeline (status in `.overnight/previews/`), then post-steps: card thumbnails, open-state thumbnails for overlays, per-item stage tones. `PREVIEW_MAX_LIBRARIES` raises the library cap (default 150) |
| `node apps/previews/adapters/run.mjs` | npm and HTML adapters (MUI, Mantine, Uiverse, …) |

**Per-library overrides** live in `apps/previews/overrides/<lib>.json`:
`indexCss` (replace the shadcn theme), `setupItems`, `extraDeps` (npm packages), `patches` (find/replace fixes to installed files), `demos` (small demo files for components that need props), `proxyBareDeps` (serve the registry through a local proxy that resolves bare self-references), `triggerSelector`, `skip`.

## Checks
`pnpm test:unit` (core logic), `pnpm check:seo` (sitemap, canonicals, titles, JSON-LD, llms.txt, broken links), `pnpm test:smoke` (Playwright), `node scripts/notify-indexnow.mjs check`.

## Ports
| Port | Service |
|---|---|
| 4321 | Site |
| 4401 | Previews (separate origin, sandboxed iframes) |
| 8088 | WordPress (local) |

Background: [PLAN.md](PLAN.md), [ARCHITECTURE.md](ARCHITECTURE.md), [TEARDOWN.md](TEARDOWN.md). Going live: [docs/GOING_LIVE.md](docs/GOING_LIVE.md). Third-party notices: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
