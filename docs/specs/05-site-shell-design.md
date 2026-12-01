# Part 05: Site shell and design system

**Purpose:** the Astro app, its design language and the shared UI every page uses.

**Stack:**
- Astro (static output), Tailwind 4, React islands only for interactive parts.
- Content collections read `packages/registry/data/*.json` and `apps/previews/dist/manifest.json`.
- Borrow good habits (not code wholesale) from `~/Videntic/astro-landing-page/web` and from HextaUI's open-source site (`github.com/preetsuthar17/hextaui`, MIT: one Next.js app holding the landing page, docs, blog, compare pages, `llms.txt` and an MCP endpoint).

## Priority order for every design decision
1. **The references below (screenshots and their actual GitHub code) come first.** They outrank everything else, including keenan-ui.
2. Clean and modern, with strict text economy (below).
3. keenan-ui's way of thinking, as a secondary lens. Its creative range is narrow, so never let it pull the design away from the references.

## References chosen by the team (Dec 1)
Code lives in `~/Videntic/component-library-refs/` and screenshots in `~/Videntic/component-library-refs/screens/` (`landing/`, `platform/`).

**Read their code and build directly from it:**
- **Reuse their mechanisms:** effects, motion code, layout and grid techniques, hover/tilt/float logic, glow and gradient construction, shader setup. Adapt them to our design tokens.
- **Licences:** HextaUI, Libraries.dev and UI Arc are MIT, so reuse is allowed. **Keep their copyright notice** in a `THIRD_PARTY_NOTICES.md` and in a header comment on any file that contains adapted code. Canvas UI is MIT + Commons Clause, which allows use as part of a website; same attribution, and flag it in `MORNING.md` for review.
- **Don't take:** their logos, brand names, marketing copy, illustrations or photos. Mechanism and feel yes, identity no.

**Marketing surfaces** (landing, compare index, about):

| Ref | Code | Take from it |
|---|---|---|
| **HextaUI** (hextaui.com) | `hextaui/app` (MIT, Next.js; the whole site is in one repo) | **The colour.** A deep plum/aubergine-to-warm-orange "sunset" gradient behind a dark page, thin vertical frame lines, a tight bold centred headline, a live product demo as the hero. Also its `/compare` pages, `llms.txt`/`ai.txt`/`mcp` |
| **Libraries.dev** (Jakub Antalik) | `libraries-dev/sites/home` (MIT, Vite multi-page) | **Movement and interactivity:** small live component tiles floating around the hero, each a real working component; quiet, premium, lots of black space |
| **Canvas UI** | `canvas-ui/src` (MIT + Commons Clause, Next.js) | **Interactivity with depth:** a shader/glass hero card with real components inside, a "new dimension" feeling |
| **UI Arc** (uiarc.dev) | `uiarc/registry` (components only; the site isn't in the repo) | **Spaciousness:** a huge, soft-gradient rounded hero card, a very large headline, a calm layout with lots of air |

**Inside the platform** (browse, libraries, component pages): both are closed source, so use the screenshots in `screens/platform/` and `TEARDOWN.md`.

| Ref | Take from it |
|---|---|
| **21st.dev** | **Library page:** big title + intro, **tabs with counts** (Components 12K · Templates · Themes), **filter chips with counts** (Heroes 1.4K, Buttons 1.8K…), search on the right, a rich thumbnail grid. **Libraries index:** left sidebar with search, Grid/List toggle, sort, and categories with counts; cards with logo, handle, description, component count, views, updated. **Component page:** two columns (author, title, category, stats and a primary action on the left; a big live preview with a mode toggle on the right), then About plus a metadata table (author, category, licence, source) |
| **devlibraries.com** | **App shell** (`devlib-home-app.png`): a slim left **icon rail** (Home, Explore, Bookmarks, Search · Libraries, Tools, References, Resources, Skills · Suggest, MCP, theme, sign-in), a centred pill **search** at the top, and a home page made of **horizontal rows** ("Top libraries", "Top components", "Top tools") of large dark cards with a live preview, each with "See all". **Library view** (`devlib-library-app.png`): a second sidebar with the library header (logo, name, licence badge, GitHub/Sponsor buttons, author), "160 components", and a **collapsible category tree** (Actions, Data, Feedback, Inputs…), plus "Download all .zip". The main pane shows title, description, **dependency chips**, a **Preview/Code toggle**, and actions (Light, Reload, Bookmark, Copy code, Add to, Export). **Category page** (`devlib-category.png`): breadcrumb, H1, an SEO intro with counts, and a card grid. Note: a clean headless browser was shown a "Sign in to DEV" modal; a normal browser isn't. Either way, **we never gate browsing** |

## How to design: references first, then clean and modern, then keenan-ui
- **Start every page from its references:** open the screenshots and read the relevant code in `~/Videntic/component-library-refs/` before designing. For example:
  - landing hero → HextaUI's `app/[lang]/page.tsx` + its gradient/frame components, and Libraries.dev's `sites/home` (floating live tiles, motion)
  - glass/shader depth → Canvas UI's `src`
- **Then load the `keenan-ui` skill as a secondary lens** (it never overrides the references):
  - read its confirmed-taste cases and `design-intent`
  - state a point of view: who the surface is for, the one thing they come to do, and what we do that a generic version wouldn't
  - every visible value needs a reason; if removing an element breaks nothing, remove it
  - choose the mode per surface: **website** for landing and marketing, **in-platform** for browse, library and component pages
- **Where keenan-ui is thin or silent, these win:**
  - **Clean and modern.** The references (HextaUI, Libraries.dev, Canvas UI, UI Arc, devlibraries, 21st.dev) are calm, precise and uncluttered. Match that bar.
  - **Text economy (strict).** The references carry very little text. Don't add text that doesn't help someone act:
    - **Platform pages** (devlibraries-clean): titles, short labels, counts and actions only. No explanatory paragraphs, helper sentences or descriptions under every item. One line per card at most. Reasons and details live behind a click (detail view, "Details" disclosure, tooltip).
    - **Marketing pages:** text belongs in the hero (headline plus one sub-line), inside cards that need it (a feature card, FAQ), and in short captions. No walls of text, no "Welcome to…" filler, no repeated explanations.
    - **SEO text without clutter:** the intro sentences and facts that search engines and AI need go **below the main content** (an "About this comparison" section, or the Details disclosure), at most 2–3 short lines above the fold. They're still server-rendered.
    - **Labels:** say what the user gets, short ("Copy install", "Compare 12"), and never explain the UI to the user.
- **Collect lessons for keenan-ui** (see Part 12.5): whenever keenan-ui's guidance was missing, wrong or too vague for a decision tonight, log it. **Don't edit the skill itself.**

## Design direction (from the team, Dec 1)
- **Dark first.** Dark is the default and the hero of every screenshot. Light mode exists but is secondary.
- **Personality over template:** every chosen ref has a point of view. Ours is "the place where all components meet": warm, cinematic and alive. **It must not look like a generic shadcn docs site.**
- **Colour:** near-black base (around `#0b0a0d`, never flat `#000`), with HextaUI-style **warm dusk gradients** (deep plum → magenta → amber/orange) used for hero glows, section transitions and the compare stage, never on every surface. Neutral greys for the chrome; **the components bring the colour.**
- **Space does the work:**
  - generous section padding (120–160px desktop)
  - wide gutters, content max width around 1200px, with full-bleed hero moments
  - a big, tight headline (64–80px desktop, letter-spacing −0.03em)
  - few elements per screen
- **Movement and interactivity (Libraries.dev / Canvas UI):** real components as the visual. Floating live tiles, hover to play, drag or tilt for depth. Motion is purposeful and **event-driven** (on hover, scroll-in, click), never continuous loops. Respect `prefers-reduced-motion` with static fallbacks. **At most 4 live iframes at once**, so decoration uses lightweight in-page demos or thumbnails.
- **Type:** a characterful grotesk for display (e.g. Geist or Inter Display at tight tracking; consider one distinctive display face), Geist for UI, a mono for code and small labels (as HextaUI and Watermelon use for metadata).
- **Shape:** 16–24px radius on hero and stage cards (UI Arc), 12–14px on tiles, hairline 1px borders at low opacity, thin vertical frame lines (HextaUI).
- **Platform surfaces stay calmer** than marketing ones: 21st-style density and clarity, with the brand gradient only as an accent (active tab, empty states, the compare stage glow).
- **Avoid:** flat generic docs look, purple-AI gradient clichés, continuous animation, cramped grids.

## Tasks
- [x] 05.1 **Tokens** (CSS variables in light and dark) and Tailwind theme mapping.
- [x] 05.2 **UI kit:** Button (primary/secondary/ghost), IconButton, SegmentedControl, Chip, Card, Tabs, Disclosure, Toast, Tooltip, CodeBlock with copy, Kbd. Document each one on a hidden `/_kit` page (noindex).
- [x] 05.3 **Layout:**
  - **Header:** logo placeholder + `SITE_NAME`, nav (Compare, Libraries, Blog), ⌘K search button, theme toggle, shortlist tray button with count.
  - **Footer:** methodology, opt-out, licence policy, GitHub link, "Not affiliated with any listed library".
- [x] 05.4 **Search (⌘K):** a build-time index (Pagefind or MiniSearch) over libraries, components and compare types. Keyboard-first, grouped results, and recent searches in `localStorage`.
- [x] 05.5 **Global shortlist:** `localStorage`, no account. A floating tray "Shortlist (n)" opens `/shortlist?items=lib/item,…`, which shows the chosen previews side by side, has "Copy link" and "Copy all install commands", and lets you remove items.
- [x] 05.6 **Static pages:** `/about`, `/about/methodology` (inclusion rules, how previews are built, measured facts, ordering, licence policy), `/about/opt-out` (mailto placeholder), and a 404.
- [x] 05.7 **Design review** after Parts 04, 06 and 07 exist: screenshot the key pages, run the `keenan-ui` or `impeccable` skill if available, and fix the top 5 issues.

## Acceptance
- `pnpm --filter site build` succeeds. `/_kit` shows every component in light and dark.
- ⌘K opens from any page and finds "date picker", "Aceternity" and "MUI".
- The shortlist persists across pages and the `/shortlist` URL round-trips.
- No hard-coded colours outside the token file (`git grep -nE "#[0-9a-fA-F]{6}" apps/site/src` only in tokens).
