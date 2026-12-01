# Part 12: Design review loop against the inspiration

**Purpose:** don't stop at "it works". Compare our pages with the team's chosen references and iterate until they hold up. **Run after Parts 04–07 are built, before Part 11's final screenshots.**

**References** (screenshots in `~/Videntic/component-library-refs/screens/`):
- **Marketing pages** (landing, `/compare` index), against `landing/`:
  - **HextaUI:** colour and dusk glow
  - **Libraries.dev:** live floating components, movement
  - **Canvas UI:** interactive depth
  - **UI Arc:** spacious hero card, huge headline
- **Platform pages** (`/components`, `/components/[type]`, `/libraries`, a library page, a component page, `/compare/date-picker`), against `platform/`:
  - **devlibraries:** app shell, library sidebar, Preview/Code
  - **21st.dev:** tabs and chips with counts, grids, component page

## The loop (per page; at most 3 rounds)
1. **Capture** our page at 1440×900 and 390×844, **dark mode**: above the fold, plus one full-page shot. For the landing page, also capture after hovering a floating tile and after clicking "Open all".
2. **Side-by-side sheet:** compose our screenshot next to its 2–4 references into one image (an HTML grid screenshotted with Playwright) → `.overnight/design/<page>-round<N>.png`.
3. **Critique with 3 fresh critic subagents.** Each gets only the sheet, the rubric below and its persona, and must be harsh. **Default to FAIL.**
   - **Senior product designer:** taste, hierarchy, spacing, personality.
   - **Front-end developer who uses 21st.dev and devlibraries daily:** is it intuitive, fast to scan, can I find and copy things?
   - **First-time visitor from X:** within 5 seconds, do I get it, does it look premium, would I share it?
4. **Score each rubric line 1–10** and give the **top 5 concrete fixes** (what to change, where, and why, referencing the reference image).
5. **Fix** the agreed top issues (those that 2 of 3 critics raise first), rebuild, and go to step 1.
6. **Pass:** every critic's average is at least 8 and no line is below 6. **Stop** after round 3 even if not passing; record the remaining gaps.

## Rubric
| # | Line | What "10" looks like |
|---|---|---|
| 1 | **Personality** | Clearly its own thing. Couldn't be mistaken for a default shadcn docs site |
| 2 | **Colour and mood** | Dark-first, warm dusk glow used as a moment (HextaUI level), with chrome quiet and components bringing the colour |
| 3 | **Space** | Generous like the refs: big type, air between sections, few elements per screen (marketing). Platform pages are dense but never cramped |
| 4 | **Movement and interactivity** | Real components react to the pointer (Libraries.dev / Canvas UI). Event-driven, smooth, nothing looping |
| 5 | **Hierarchy and clarity** | The one thing to do on each screen is obvious in under 5s |
| 6 | **Platform usability** (platform pages) | As intuitive as 21st.dev/devlibraries: find, filter, preview, copy in at most 3 clicks |
| 7 | **Polish** | Alignment, consistent radii and borders, crisp type, good empty and loading states, focus states visible |
| 8 | **Mobile** | Still feels designed at 390px, not just stacked |
| 9 | **Text economy** | As little text as the references. Platform pages read like devlibraries: titles, labels, counts, actions; no helper sentences. Marketing text only in the hero, needed cards and captions. Every sentence earns its place |

**Critic briefing:**
- **The references are the bar.** Critics judge "does this hold up next to HextaUI / Libraries.dev / Canvas UI / UI Arc (or devlibraries / 21st.dev)?" first.
- **Suggested fixes should point at a concrete mechanism** in the reference code (`~/Videntic/component-library-refs/`) when one exists.
- **Secondary lens:** each critic also gets a short summary of the `keenan-ui` skill's stance (point of view; every element needs a reason; remove what breaks nothing; website vs in-platform mode) and the text-economy rules from Part 05. Line 9 is pass/fail-critical: **any critic scoring it below 7 forces a text-cutting round.**

## Guardrails
- Take **patterns and feel** from the references. Never copy their text, logos, illustrations or exact layouts pixel for pixel.
- Keep the performance rules: at most 4 live iframes at once, no continuous animation, reduced-motion fallbacks. A fix that breaks these is rejected.
- **Time box:** 20 minutes per round per page; the whole Part about 3 hours. Landing and `/compare/date-picker` come first, since they matter most.

## Tasks
- [ ] 12.1 Landing page: run the loop.
- [ ] 12.2 `/compare/date-picker`: run the loop.
- [ ] 12.3 `/components/[type]` + `/libraries` + one library page + one component page: one combined loop (platform consistency).
- [ ] 12.4 Write `.overnight/design/REPORT.md`: per page, the rounds, scores, what changed, the final sheet, and the remaining gaps. Link it from `MORNING.md`.
- [ ] 12.5 **keenan-ui lessons** (Keenan wants to improve the skill from tonight):
  - **Capture during the night:** every time keenan-ui's guidance was missing, too vague or contradicted what the references and critics showed, note it in `.overnight/design/keenan-ui-lessons.md`.
  - **At the end, append the lessons** to `~/.claude/skills/keenan-ui/inbox.md` under **"## Pending"**. Follow the inbox's existing format:
    - a dated heading: `### 2026-12-02, CompareComponents overnight build`
    - a short summary list
    - then one entry per lesson: surface, what was visibly wrong or missing, the evidence (sheet path, critic quotes), the proposed rule, before/after screenshots under `.overnight/design/`, and `Review: unreviewed`
  - **Never edit `SKILL.md` or `references/`.** Keenan reviews the inbox himself.
  - Expected themes: text economy on platform pages, dark-first colour moments, motion that's event-driven, browse-density patterns from devlibraries/21st.dev, compare-page UX.

## Acceptance
- Every page above has at least 1 round, with a sheet and three critiques saved.
- Landing and `/compare/date-picker` either pass, or show 3 rounds with improving scores and listed gaps.
- No performance or accessibility check from Parts 04/06 regresses after the fixes.
