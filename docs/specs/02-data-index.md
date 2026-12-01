# Part 02: Data and index (Tier 1: index everything)

**Purpose:** know every library worth listing, with licence, health and items, classified into component types. Pure data, no rendering.

**Inputs:**
- `packages/registry/curated.json` (about 75 hand-picked libraries; each has an `adapter`: `registry`, `registry-probe`, `npm`, `html`, `source` or `index-only`, and `featured` ones are always included)
- shadcn's public index `https://ui.shadcn.com/r/registries.json` (about 630 entries on Dec 1: 504 healthy, 47 degraded, 20 observing, 60 unavailable)

**Outputs** in `packages/registry/data/`:
- `libraries.json`
- `items/<lib>.json`
- `curated.resolved.json`
- `taxonomy.json`
- `licences.json`

## Tasks
- [ ] 02.1 **Resolve the curated list.**
  - For every `registry-probe` entry, try `{homepage}/r/registry.json`, `{homepage}/registry.json`, `{homepage}/r/index.json`, then find the GitHub repo (homepage footer or `gh search repos`) and look for `registry.json`.
    - **Found:** adapter `registry` with a URL template (example: Beautiful UI was found at `https://www.beautifului.dev/r/registry.json`).
    - **Open source with a licence but no registry:** `source`.
    - **Otherwise:** `index-only`.
  - Resolve every `verify: true` field (licence, pricing, framework) and keep the evidence URL.
- [ ] 02.2 **Expand the list (cap: 40 additions).**
  - **Bar:** OSI licence, updated within 6 months, and either at least 1,000 GitHub stars or present in at least 2 of: awesome-shadcn-ui, shadcn.io/awesome, awesome-react-components, the shadcn directory.
  - **Optional:** if a logged-in X session exists in the preview browser, search X for "ui library"/"component library" posts with 300+ likes from the last 90 days and add names that appear repeatedly.
  - Log each addition with evidence.
- [ ] 02.3 **Ingest registries.**
  - **Which:** shadcn index entries with status `healthy`, `degraded` or `observing`, not hidden, **plus** every curated `registry` entry. Drop only `unavailable`.
  - **Per library:** fetch its index (`{name}` → `registry`; for `{style}` templates, try the styles in its index, then `new-york`, then `default`).
  - **Store:** name, namespace, homepage, description, URL template, health status and score, ranking score, item count, and items (name, type, title, description, dependencies, registryDependencies, categories).
  - **Fetching:** concurrency 8, 10s timeout, 2 retries, `User-Agent: component-library-indexer (+repo URL)`, raw responses cached in `.cache/registries/` so reruns are free.
- [ ] 02.4 **Licences.**
  - For each library, find its GitHub repo and run `gh api repos/{o}/{r}/license` (authenticated: 5,000 requests/hour).
  - Also check `LICENSE*` files shipped inside registry items (Siteplane ships `LICENSE.siteplane-ui`).
  - Record the SPDX id or `unknown`.
  - **Previews** go to OSI-licensed libraries **plus an explicit allowlist of source-available licences that permit use as part of a website**. Allowlisted so far: React Bits, "MIT + Commons Clause", which allows use "as part of an application, website, or product"; we don't sell it.
  - **Allowlisted libraries:** show the exact licence name, and add them to "Needs a human: licence review" in `MORNING.md`.
  - **Everything else:** listed with "Licence: not stated" and no previews.
- [ ] 02.5 **Classify into component types.**
  - **Canonical types:** date-picker, data-table, combobox, select, dialog, drawer, toast, command-menu, tabs, accordion, button, input, textarea, checkbox, switch, slider, calendar, carousel, pricing, hero, navbar, sidebar, footer, card, avatar, badge, tooltip, popover, dropdown-menu, file-upload, chart, text-effect, background, marquee, otp-input, rating, stepper, timeline, kanban, chat, loader.
  - **Method:** rules on name and title first, then synonyms (modal → dialog, sonner → toast, cmdk → command-menu, spinner → loader). Everything else is `other`.
  - **Role:** `demo` (`registry:example`, or a name ending `-demo`/`-example`), `ui`, `block`, `style` (setup items like Beautiful UI's `foundation` or Siteplane's `base`), `other`.
- [ ] 02.6 **Summary:** counts by status, adapter, framework, licence and type. Write them to `MORNING.md`.

## Acceptance
- `libraries.json` has **at least 450 libraries** and every curated `featured` library (Aceternity included, even though it's degraded).
- Every library record has `licence`, `adapter`, `framework` and `pricing` (or `unknown`).
- `taxonomy.json` has at least 6 libraries under `date-picker` and at least 6 under one visual type (`text-effect`, `button` or `background`).
- Rerunning ingest with a warm cache finishes in under 2 minutes.
