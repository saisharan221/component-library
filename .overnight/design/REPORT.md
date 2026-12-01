# Part 12 design review: report

Three critic personas (senior product designer, front-end developer who uses 21st.dev/devlibraries daily, first-time visitor from X), fresh subagents each round, scoring a 9-line rubric against the team's reference screenshots. Sheets compose our capture (1440 and 390, dark) beside the references. Sheets and captures live next to this file (`<page>-round<N>.png`, `<page>-r<N>-*.png`); critiques in `critique-r<N>-*.md`.

## Phase 2 (rounds 4–6)
Three more rounds with fresh critics, after reading the round-3 gaps and the reference code/screenshots each time.

| Page | Round 4 | Round 5 | Round 6 |
|---|---|---|---|
| Landing | 7.25 / 7.3 / 6.8 | 6.9 / 6.8 / 6.75 | **7.6 / 7.5 / 7.0** |
| /compare/date-picker | 7.9 / 6.7 / 6.3 | 7.1 / 6.8 / 7.0 | **7.5 / 7.3 / 7.0** |
| Platform | 6.7 / 5.7 / 5.8 | 6.6 / 6.2 / 6.6 | **6.7 / 6.3 / 6.9** |

Round 6 is the best of all six rounds on every page; none reached 8. The loop stopped after the three extra rounds allowed. Critics began contradicting each other (round 4: remove thumbnails from library cards; rounds 5–6: add them back), a sign the remaining distance is taste variance as much as defects.

**What changed in Phase 2** (in order): open-state thumbnails; per-item stage tones; clean display titles; real library icons (504 of 637, fetched at index time, no generated stand-ins); compare tiles back to 2 columns with a one-row footer (facts line toggles Details, one "Copy install"); secondary settings in one labelled View panel; landing hero shortened so the live stage reaches the first screen; /libraries cards in 21st.dev style with collapsible filters and a sort select; **previews default to each library's light mode on the dark chrome** (the prototype's default; components bring the colour); phone toolbar in one row; accessibility 100 on landing, compare, libraries and component pages.

**Still open after round 6:** the libraries index is text-only (critics split on thumbnails); the component page feels sparse for very small components; the hero tiles don't yet echo "same component, many libraries"; the bordered tile inside the compare card is still read as nested frames by some critics.

## Scores (average per critic, rounds 1–3)
| Page | Round 1 | Round 2 | Round 3 |
|---|---|---|---|
| Landing | 6.0 / 6.6 / 5.75 | 7.0 / 6.6 / 6.4 | 7.1 / 7.4 / 7.3 |
| /compare/date-picker | 4.3 / 4.9 / 4.6 | 6.2 / 5.8 / 5.6 | 6.9 / 6.5 / 6.1 |
| Platform (/libraries, /components/date-picker, a library page, a component page) | 4.0 / 5.2 / 4.6 | 5.9 / 6.0 / 5.7 | 6.5 / 6.8 / 5.8 |

**Result:** no page reached the pass bar (every critic ≥ 8, no line < 6) in 3 rounds; scores rose every round and no rubric line ended below 5. Line 9 (text economy) rose from 4–6 to 7–8.

## What changed
**Round 1 → 2**
- Removed every `·` separator and status dot (keenan-ui firm rejection; refs use spacing).
- Compare toolbar collapsed from two rows of 10+ controls to one row; "Open all" became a toggle; mode/theme/shortlist-only became icon buttons with tooltips.
- Per-row shared stage heights with vertically centred components (was one global height, which left most tiles empty).
- Leaner tiles: library, item, facts line, Details, install row; source link moved into Details.
- Hero: one primary CTA, plain count pill, one-sentence subline; landing stage without nested cards or eyebrow.
- Library cards without generated letter avatars; one-line descriptions; filters behind a disclosure on phones; SEO fact sentences moved below the content.
- Component page: one split "Copy install" button (menu: Copy code, Copy for Claude), quiet "Compare 15" link.

**Round 2 → 3**
- Floating tiles larger and lit (lifted stage gradient, 1.3× live content); three live tiles kept on phones.
- Shorter hero so the live compare stage enters the first screen; stage has no outer panel.
- Compare: "Open all" is the primary button, "Copy link" secondary, 3 columns at wide desktop, phone toolbar edge fade, stronger header glow.
- Platform: content-cropped card thumbnails regenerated tighter (2,916), one large thumbnail per library card, 13px+ meta, bigger component title, wrapped setup code, library name first on component cards.

## After the loop
- **Gap 1 addressed:** overlay components (date pickers, comboboxes, selects, menus, popovers, command menus) now have open-state thumbnails captured by `apps/previews/pipeline/open-thumbs.mjs` (108 items), and their live previews open themselves on the compare page (desktop view) so thumbnail and live state match. See `.overnight/shots/compare-open.png`. Not re-scored by critics.

## Remaining gaps (round 3, agreed by 2–3 critics)
1. ~~**Previews stay closed or small in their frames.**~~ (addressed after the loop for overlay types, see above) Date pickers show only their trigger until "Open all"; a compare page should show the component's open state. Suggested fix: per-type "open" thumbnails captured by the quality gate after `cmp:open`, and an `autoOpen` preview param.
2. **Thumbnail stages vary** between bright white and near-black. Suggested fix: per-item stage tone chosen from the thumbnail's background, or light thumbnails for dark-on-dark items.
3. **Small, dim meta text** in the libraries sidebar and on cards (critics read it at sheet scale, but it is 13px grey on dark).
4. **First screen** should show a legible comparison, not the stage toolbar; the hero tiles carry no library identity until hover.
5. **Library cards lack identity** without logos (we don't hot-link logos); only a thumbnail.
6. **Component page** feels empty for small components (e.g. a one-line text effect in a large stage).

## Checks after the fixes
- Mobile Lighthouse on the landing page before the loop: performance 94, accessibility 96 (re-run in Part 11).
- Still at most 4 live iframes, no continuous animation (loader spins only while hovered), reduced-motion fallbacks intact.

## keenan-ui lessons
See `keenan-ui-lessons.md`; appended to `~/.claude/skills/keenan-ui/inbox.md` under "Pending" as CC-01…CC-06.
