# Part 11: QA and the morning report

**Purpose:** prove what works, show it, and hand over clearly.

## Tasks
- [ ] 11.1 **Playwright smoke suite** (`tests/smoke.spec.ts`, `pnpm test:smoke`):
  - landing renders; hero "Open all" opens at least 3 pickers
  - `/compare/date-picker`: Desktop/Phone, dark mode, filter chips, shortlist URL round-trip, at most 4 live iframes
  - `/libraries` filters
  - a library page and a component page, with the credit header in copied code
  - ⌘K finds "date picker"
  - `/blog` and a post
  - 404
- [ ] 11.2 **Link check** over the built site (no broken internal links). Keyboard pass on a compare page (tab order, focus visible, Esc closes).
- [ ] 11.3 **Screenshots** in light and dark, at 1440 desktop and 390 phone, into `.overnight/screens/`: landing, `/compare`, `/compare/date-picker`, one visual compare page, `/libraries`, Aceternity's library page, a component page, `/blog`, a post.
- [ ] 11.4 Link Part 12's `.overnight/design/REPORT.md` (the design review loop against the inspiration) in `MORNING.md`. Don't redo it here.
- [ ] 11.5 **Finalise `MORNING.md`.**

## `MORNING.md` structure
```
# Morning report
## Status (one line)
## How to look at it
  pnpm i
  pnpm previews:serve        # :4401
  pnpm dev                   # :4321
  pnpm wp:up                 # :8088 (WordPress)
## Numbers
  libraries listed · registries ingested · items indexed · libraries previewed (by adapter) ·
  previews passed / failed · compare pages · blog posts
## Screenshots (links into .overnight/screens/)
## Progress log (HH:MM part.task: result)
## Not done and why
## Needs a human (decisions, accounts, secrets, payments, logins)
## Libraries needing an override (name, symptom, suggested fix)
## Known bugs
## Commits tonight (git log --oneline)
```

## Acceptance
- `pnpm test:smoke` passes (or every failure is listed under Known bugs with a reason).
- All 18 screenshots exist and are linked.
- `MORNING.md` has every section filled.
