# Sites tool (`@cc/sites-tool`)

`/sites` shows real product UI with each part outlined, the closest installable Kesai previews
of the same component type, and what the product itself builds it with. This package produces
that content. Everything a reviewer needs to audit lives in git:

```text
content/<site>/site.json              the site, its screens and parts (reviewed, human-readable)
content/<site>/<screen>.<variant>.webp  screenshots: light, dark (when the site has one), phone
eval/judgments.json                   blind human picks used to choose the matching weights
```

## Rules

- **Public pages only.** No logins, no cookies carried between pages, no forms submitted.
- **robots.txt is obeyed** for our token (`KesaiSites`) and for `*`; disallowed pages are refused.
- **Polite.** One page at a time, at least 6 s between loads on a host (more if it asks), and an
  honest user agent: `… KesaiSites/1.0 (+https://kesai.dev/sites)`.
- **No bot-challenge bypassing.** A challenge, captcha or 4xx/5xx stops that site.
- **No personal content.** Names and avatars are blurred with `capture.redact` selectors.
- **Credit.** Every screenshot is shown with the product's name, the source URL and the date.
- **Never claim without a source.** `confirmed` and `likely` claims need an `https://` URL
  (enforced by the schema and a database check constraint); `own` means in-house with no code.
- Notion, Figma, Atlassian and Attio are on hold.

## Workflow

```bash
bun run src/probe.ts https://play.grafana.org/dashboards        # find selectors for parts
bun run capture -- --only grafana                               # screenshots + measured boxes
bun run src/outline.ts --only grafana [--variant dark]          # check boxes by eye (.cache/outline)
bun run candidates -- --manifest https://previews.kesai.dev/manifest.json --out .cache/candidates.json
bun run match -- --only grafana --sheets                        # rank previews, review sheets in .cache/sheets
bun run check --fix                                             # validate + canonical format
```

Then set each part's `status`: `approved` only when the type and the top matches are genuinely
sensible, `hidden` (with a `review` note) when they would mislead, `draft` while no previews of
that type exist yet. Only approved parts are public.

Parts are measured from DOM selectors at capture time, so a re-capture keeps boxes right. Use a
manual `box` (relative 0–1) only where no stable selector exists. Set the site's `hero` to the
`<screen>/<part>` that represents it best: the gallery leads with that part next to its match.

`build-sites` cuts every non-hidden part out of its screenshot (light, and dark when captured)
with a thin margin of its own surface, and records the edge colour, so pages show each part as
its own crisp image on a matching stage.

Each site has a small `logo.png` next to its `site.json`: the product's own official icon, used
only to identify it next to its name (16–24px). `bun run src/logo.ts --only <slug>` fetches it
from the product's site (apple-touch-icon, icon links, then `/favicon.ico`, robots.txt checked),
resizes it to 128px without recolouring, and records the URL in `logo.source`. Set `logo.from`
when the icon lives on a different page than `url`. Without a logo the pages show an initial.

## Matching

Same component type only, then ranked by visual similarity between the part's crop and each
preview thumbnail (light against light, dark against dark): shape, layout grid, density, colour
and theme, all computed with sharp. No model downloads, no paid APIs, deterministic in CI.
`bun run src/evaluate.ts` scores weight variants against `eval/judgments.json` (overlap@3:
default 1.86 of 3, random order 1.12, catalog order 0.86). Add judgments when you review new
parts; re-run it before changing weights.

## Publishing

`.github/workflows/publish-sites.yml` runs after each successful Deploy web on `main` (so after
the migrations), weekly, and on demand; set the `SITES_ENABLED` variable to `false` to stop it. A read-only job
exports live previews, a credential-free job validates, re-matches and builds
`dist/` (content-hashed images + `rows.json`), and a trusted job uploads to R2 (`sites/` prefix,
immutable) and upserts in one transaction. Locally:

```bash
bun run build-sites && bun run publish-sites --dry-run
```

Takedowns: see `docs/runbook.md`.
