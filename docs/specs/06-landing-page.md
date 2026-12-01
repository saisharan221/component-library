# Part 06: Landing page

> **Status:** direction agreed (Dec 1); the detailed section-by-section design will be refined with the team. Build this version **dark first**, with each section a separate component in `apps/site/src/components/landing/`, so sections can be restyled or reordered without rewrites. Read `05-site-shell-design.md` → "References chosen by the team" and "Design direction" first, and look at `~/Videntic/component-library-refs/screens/landing/` (HextaUI, Libraries.dev, Canvas UI, UI Arc).

**Purpose:** in 5 seconds, show what this is, make it feel alive, and get people into a comparison.

**Build from the reference code, not from scratch.** Before writing a section, read how the references do it and adapt their mechanism (with MIT attribution per Part 05):
- **HextaUI** (`hextaui/app`, the landing page and its components): dusk gradient, frame lines, hero layout, demo stage.
- **Libraries.dev** (`libraries-dev/sites/home`): floating live component tiles and their motion.
- **Canvas UI** (`canvas-ui/src`): glass/shader depth for the compare stage.
- **UI Arc's** spacious hero card (screenshot).

The references outrank keenan-ui here.

**Feel:**
- **HextaUI's colour:** a dark page with a warm plum → orange dusk glow.
- **Libraries.dev and Canvas UI's movement:** real components floating, reacting and inviting you to touch them.
- **UI Arc's spaciousness:** a huge headline, a big soft hero card, lots of air.

## Structure
1. **Hero (full-bleed, dark, with a dusk-gradient glow from the bottom, à la HextaUI; thin vertical frame lines):**
   - **Headline:** "Every component, compared side by side." Tight and huge (64–80px). **Sub-line:** "Live previews from {N} libraries: shadcn registries, npm packages and HTML kits. Free, no signup."
   - **Floating live tiles around the headline (à la Libraries.dev):** 6–8 small cards, each a real tiny component from a different library (a toggle, a loader, a button, a date chip, a slider). They respond to hover and pointer (tilt, play), drift slightly into place on load, then stay still. **No continuous loops.** Lightweight in-page demos, not iframes.
   - **Actions:** primary "Compare date pickers", secondary ⌘K search.
2. **The compare stage (the "wow", à la Canvas UI and UI Arc):**
   - **Stage:** a big rounded stage card (16–24px radius) with a soft gradient edge glow, containing a **live mini-compare of 3–4 date pickers from different ecosystems** (e.g. a shadcn registry, MUI, Mantine), with **Open all** and **Desktop/Phone**.
   - **Behaviour:** reuses Part 04's island, thumbnails first, live on interaction, at most 4 iframes.
   - **Caption:** "Same component. Different libraries. Decide in seconds."
3. **Proof numbers (mono labels, big numerals):** libraries indexed, components indexed, live previews, compare pages. Real data.
4. **Featured comparisons:** 6 large cards with thumbnail mosaics (date picker, a visual type, dialog, data table, toast, button). Hovering a card fans out its mosaic.
5. **How it works:** 4 spacious steps (built from source · isolated and safe · credited and licensed · free, no signup), each with a small live illustration rather than an icon.
6. **Library wall:** featured library names (and logos only where licensing allows) in a slow, hover-to-reveal grid that links to library pages.
7. **FAQ:** 10 short, factual Q&As people ask AI. For example:
   - "Is it free?"
   - "Where do the components come from?"
   - "How is this different from 21st.dev or devlibraries?"
   - "Can I use it with Claude or Cursor?"
   - "How do I get my library listed or removed?"
8. **Closing CTA (dusk glow again):** "Start comparing", with search.

## Tasks
- [x] 06.1 Build sections 1–8 as separate components fed by real data. Dark first; light mode works but is secondary.
- [x] 06.2 **Floating tiles:**
  - 6–8 tiny in-page demos (not iframes), pointer/hover interactions, entrance animation once, then still
  - static under reduced motion
  - lazy-hydrated (`client:visible`)
- [x] 06.3 **Compare stage:** previews load only after first paint (thumbnails first), never more than 4 live iframes.
- [x] 06.4 **Copy:** write it (it will be improved later) and list it in `content/COPY_NOTES.md`.
- [ ] 06.5 **Screenshots** of the result next to the four reference screenshots, saved to `.overnight/screens/landing-vs-refs.png`, for the morning review.

## Acceptance
- **Mobile Lighthouse** (local): performance at least 90, accessibility at least 95. No layout shift from tiles or previews.
- **Playwright:** the stage's "Open all" opens at least 3 pickers; hovering a floating tile changes its state; the numbers match the data files.
- **Under `prefers-reduced-motion`:** no entrance animations and no tilt.
- **No section** feels like a default shadcn docs page (design-review pass in Part 05.7 / 11.4 against the references).
