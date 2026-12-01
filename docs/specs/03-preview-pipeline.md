# Part 03: Preview pipeline (Tier 2: live previews of the best)

**Purpose:** turn source code into safe, fast, live previews with measured facts, at scale (target: 2,000–3,000 passing previews).

**Starting point:** the prototype in `apps/previews/`:
- `build.mjs`: clones the template per library, runs `npx shadcn add`, builds with Vite, and injects the bridge that reports height and handles `cmp:open`/`cmp:close`.
- `entries.json`: per-library overrides such as `indexCss`.
- `site/`: the compare page.

Read the prototype before changing it.

**Proven lessons:**
- **Libraries need setup.** Siteplane needs its own stylesheet instead of shadcn's theme. Beautiful UI has a `foundation` style item to install first.
- **Tile width matters.** A phone-width tile makes some libraries switch to their mobile layout.
- **Single-file builds are too big** (0.7–1.7 MB).
- **Full-screen backdrops** must be excluded from height measurement.

## Tasks
- [ ] 03.1 **Worker pool.**
  - Four parallel workers, one library per worker at a time.
  - Per library: clone the template once, install setup items first (any item with role `style` or a `base`/`foundation` item), then install and build all its chosen items in that one project. **Install once, build many.**
- [ ] 03.2 **Overrides.** `apps/previews/overrides/<lib>.json` can hold `indexCss`, `provider` (import + wrapper component), `triggerSelector` (for "Open all"), `extraDeps`, `skip` (items), `viewportMin`. Migrate Siteplane's override from `entries.json`.
  - If a library's first build fails the quality gate, fetch its installation docs once (`{homepage}/docs/installation` or the README), try to infer the setup (CSS import, provider), and retry once.
  - If it still fails: status `needs-override` with the symptom. Move on.
- [ ] 03.3 **Selection and order.**
  1. **Featured curated libraries first.**
  2. **Then by `ranking.score`,** up to **150 licensed libraries.**
  3. **Up to 25 items per library**, prioritised: demos of compare types → other demos → blocks.
  4. **Within the run,** build every library's **date-picker** and **one visual type** first, so the hero compare pages exist even if the night is cut short.
- [ ] 03.4 **Smaller builds.**
  - Stop single-file inlining. Each library builds as a small multi-page Vite app with shared hashed `vendor.js`/`styles.css` plus one `<item>.html` per preview.
  - Fonts are referenced, not base64-inlined.
  - **Target:** under 150 KB gzipped for the second preview from the same library.
- [ ] 03.5 **Bridge (keep and extend).**
  - Keep: height reporting (ignore elements taller than 90% of the viewport, and invisible ones), `cmp:open`/`cmp:close` (using `triggerSelector` if present), `?mode=dark`, the page-wide `bg-background`.
  - Add `?theme=<base64 json of shadcn CSS vars>` for "Try in my theme" (registry libraries only).
- [ ] 03.6 **Quality gate** (Playwright, light and dark, desktop 1024px and phone 390px). Each preview must:
  - render within 8s
  - throw no uncaught errors
  - report a content height of at least 24px
  - not be blank (more than 2% non-background pixels)
  - have its fonts and CSS loaded

  Capture `thumb-light.webp` and `thumb-dark.webp` (800px wide) and a `thumb-phone.webp`. **Failures are excluded and logged with the reason.**
- [ ] 03.7 **Measured facts per preview:** primitives (Radix UI / Base UI / React Aria / Ark UI / none), date/data engines, npm packages added beyond the base template, files added, gzipped size, pinned versions, install command, source file list (for "copy code").
- [x] 03.8 **Non-registry adapters** (after 03.3's priority builds; can be a subagent):
  - **`npm`** (MUI, Mantine, Chakra, Ant Design, HeroUI, Radix Themes, React Aria Components, Headless UI, Park UI, Liquid Metal):
    - one template per library, with its package, provider and theme set up as its docs say
    - one small demo per supported compare type, based on the library's own docs example (doc URL in a header comment), at most 8 demos and 25 minutes per library
    - install = `npm i <pkg>` plus import; label "npm package"
  - **`html`** (Uiverse from `github.com/uiverse-io/galaxy` (MIT), HyperUI, daisyUI, Flowbite, Preline):
    - static HTML previews with compiled Tailwind or the library's CSS, no React
    - classify into types (button, input, toggle, card, loader)
    - caps: Uiverse 300, others 80
    - copy = HTML/CSS; label "HTML/CSS"
  - **`source`:** pull component and demo files from the repo at a pinned commit and build like a registry item. Copy shows a source and licence header.
- [ ] 03.9 **Manifest.**
  - `apps/previews/dist/manifest.json`: lib → items, each with file paths, thumbnails, facts, quality status, adapter, install/copy action, credit (library, author, licence, source URL).
  - Per-library status files go in `.overnight/previews/<lib>.json`, so reruns skip finished work.
- [ ] 03.10 **Serve** with `pnpm previews:serve` (static, port 4401, CORS allowed for the site origin, long cache headers for hashed files).

## Acceptance
- **At least 1,000 passing previews** (stretch: 2,500) from **at least 60 libraries**, including at least 3 `npm` libraries and Uiverse.
- **The date picker has at least 8 passing previews** across at least 3 adapters.
- **Median second-preview size per library under 150 KB gzipped.**
- Every manifest entry has a credit block and a licence.
- A rerun with nothing changed skips all finished libraries in under 5 minutes.
- `MORNING.md` lists every `failed`/`needs-override` library with its symptom.
