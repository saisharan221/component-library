# Part 07: Library and component pages

**Purpose:** the browsable "library of libraries", with every library listed and every previewed component given its own page.

## Patterns to follow (see `05` → "Inside the platform", and the screenshots in `~/Videntic/component-library-refs/screens/platform/`)
- **Libraries index, like 21st.dev's:** a left sidebar (search, Grid/List toggle, sort, categories with counts) and a card grid (logo or initials, name, handle or site, 2-line description, stats row: components · previews · licence · updated).
- **Browse and category pages, like 21st.dev plus devlibraries:** big title, a one-line count (the SEO intro sits below the grid, per the text-economy rule in 05), **tabs with counts** (Components · Blocks · Compare), **filter chips with counts**, search on the right, a thumbnail grid of dark cards (preview on top; name, library · adapter/framework, one-line description).
- **Component page, like 21st.dev's:** two columns above the fold (left: library and author, title, type, stats, primary "Copy install" plus secondary "Copy code"/"Copy for Claude"; right: a big live preview with Desktop/Phone and Light/Dark toggles). Below: About plus a metadata table (library, author, type, licence, version, source, adapter).
- **App shell for the platform, like devlibraries'** (marketing pages keep the spacious top-nav layout):
  - a slim left icon rail (Home, Compare, Components, Libraries, Shortlist, Search · Blog, About · theme), a centred pill search
  - home-style "rows" of large preview cards ("Top libraries", "Most compared", "New this week") with "See all"
- **Inside a library, like devlibraries':**
  - **Second sidebar:** library header (name, licence badge, GitHub, author), component count, a collapsible category tree.
  - **Main pane:** title, description, dependency chips, Preview/Code toggle, actions (Light/Dark, Reload, Shortlist, Copy code, Copy install, Copy for Claude).
  - **Our addition:** a "Compare with N other <type>s" button.
- **Never gate browsing behind sign-in.** "No signup" is our edge.
- Calmer than the landing page: brand gradient only as an accent.

## Tasks
- [ ] 07.0 **`/components` browse hub:** all previewed components in the 21st-style grid, with type tabs and chips (with counts) and adapter/framework filters. One sub-page per type (`/components/[type]`) with a short SEO intro **below** the grid, linking prominently to `/compare/[type]`.
- [ ] 07.1 **`/libraries`:**
  - **Filters:** has previews, adapter (shadcn registry / npm / HTML / list-only), framework (React/Vue/Svelte/Solid), licence, pricing (free/paid/mixed), primitives (Radix/Base UI/React Aria/Ark).
  - **Sort:** featured, ranking, items, name.
  - **Card:** name, one-line description, item count, preview count, licence, framework, a thumbnail strip (if previewed), or their OG image (`index-only`, hot-linked with attribution).
  - **URL-synced filter state.**
- [ ] 07.2 **`/libraries/[lib]`:**
  - **Header:** name, description, links (site, repo), licence, health status (for registry libraries), adapter, framework, pricing.
  - **Setup:** for registry libraries, the `components.json` registries snippet and the first install command; for npm, `npm i` plus the provider snippet; for HTML, how to include the CSS.
  - **Previewed components:** a grid of thumbnails → component pages.
  - **All items:** a searchable list (name, type, install command) of everything in their registry, previewed or not.
  - **"Compare this library's X with others"** links.
  - **Thin-content guard:** `noindex` when the library has fewer than 3 previews (still listed in `/libraries`).
- [ ] 07.3 **`/c/[lib]/[item]`** (only for previewed items):
  - Live preview with Desktop/Phone and dark toggles (lazy).
  - Install command and "Copy code". The source comes from the manifest file list and opens with a header comment naming the library, author, licence and source URL.
  - Facts line plus Details, "Compare with other <type>s", a shortlist star, and credit.
- [ ] 07.4 **Index-only libraries** appear in `/libraries` and get a library page with links and the OG image, but no component pages.

## Acceptance
- `/libraries` lists at least 450 libraries; filters and sort work and sync to the URL.
- Every featured library has a page; Aceternity, Magic UI, MUI and Uiverse pages exist.
- Copied code always starts with the credit header.
- Thin library pages carry `noindex`; the sitemap excludes them (checked in Part 09).
