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

## Ports
| Port | Service |
|---|---|
| 4321 | Site |
| 4401 | Previews (separate origin, sandboxed iframes) |
| 8088 | WordPress (local) |

Background: [PLAN.md](PLAN.md), [ARCHITECTURE.md](ARCHITECTURE.md), [TEARDOWN.md](TEARDOWN.md).
