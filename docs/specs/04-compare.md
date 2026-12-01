# Part 04: Compare (Tier 3: the hero feature)

**Purpose:** for each component type, the same component from many libraries and ecosystems, live and side by side. This is the thing devlibraries and 21st.dev don't have.

**Starting point:** `apps/previews/site/compare/date-picker/index.html`, the approved prototype. Port its behaviour faithfully:
- **Desktop (768px) / Phone (390px) switch:** scaled to fit; the badge shows the width and zoom.
- **Open all / Close all:** via the bridge; keep the scroll position.
- **Dark mode:** reloads previews with `?mode=dark`.
- **Auto-fitting stage height:** a shared row height from the reported heights, animated, respecting reduced motion.
- **Shortlist:** star toggle, "Shortlist only", "Copy link", with state in the URL (`?view=&mode=&pick=&only=`).
- **Simplified facts:** one line (primitives · files · packages) plus a collapsed "Details" (engine, packages, size), then the install/copy row.

## Tasks
- [ ] 04.1 **Compare sets.**
  - For each type with **at least 4 passing previews from different libraries**, build a set of up to 16 entries. Mix adapters: registry, npm and HTML side by side.
  - **Order:** featured first, then ranking score, then alphabetical. **No editorial ranking.**
  - Output `packages/registry/data/compare.json`.
  - **Target:** 20+ sets. Date-picker and one visual type are mandatory.
- [ ] 04.2 **`/compare` index:** a grid of compare types with a thumbnail mosaic of their entries, entry count and adapters present. Sorted by entry count.
- [ ] 04.3 **`/compare/[type]`** as an Astro page plus a React island for the grid:
  - **Server-rendered HTML** for each entry: name, library link, adapter label, the facts line, licence, install command. Search engines and AI must see all facts without JavaScript.
  - **Filter chips:** All · shadcn registry · npm package · HTML/CSS.
  - **"About this comparison" section below the grid** (not above it; text economy, see 05), written from the data: what differs, e.g. "9 of 14 are built on Radix UI; file counts range from 4 to 105; 3 switch to a bottom sheet on phones". Above the fold: title, a count line, and the controls only.
- [ ] 04.4 **Lazy loading (required at this scale):**
  - Each tile shows its thumbnail first (light or dark per mode; phone thumbnail in Phone view).
  - The live iframe loads on interaction (hover/focus/tap) or when the tile has been in view for 600ms.
  - **At most 4 live iframes at once.** When the limit is reached, unload the iframe furthest off-screen (back to its thumbnail).
  - "Open all" first loads the visible tiles live (respecting the limit), then opens them.
- [ ] 04.5 **"Try in my theme"** (registry entries only): a popover with colour, radius and font. It posts `?theme=` to the previews.
  - **Off by default,** with a visible label "Previewing in your theme" while on.
  - npm and HTML entries show "Theme preview not available".
  - Copying code is never affected.
- [ ] 04.6 **Accessibility:**
  - every control keyboard-reachable, visible focus, `aria-pressed` on toggles
  - each iframe has a title, e.g. "<Library> <type>, live preview"
  - Esc inside the grid triggers Close all
  - respects reduced motion

## Acceptance
- At least 20 `/compare/<type>` pages build.
- `/compare/date-picker` shows at least 8 entries across at least 3 adapters.
- With JavaScript disabled, every entry's facts and install command are in the HTML.
- **Playwright:** Open all opens at least 3 visible previews; Desktop/Phone switch changes the badge; the shortlist URL round-trips; never more than 4 live iframes at once (count `iframe[src]`).
- **Landing page performance budget for the first screen of a compare page:** at most 4 live iframes and thumbnails under 120 KB each.
