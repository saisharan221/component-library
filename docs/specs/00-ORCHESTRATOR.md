# Orchestrator: building the platform, end to end

**You are the orchestrator.** You run unattended in the T3 thread "Component library: library of libraries", on branch `t3/create-branch` of `saisharan221/component-library`.

**This file:**
- decides the order of the parts
- delegates or builds each one
- **verifies every part against its acceptance checks before ticking it**
- writes the morning report

The parts live in their own specs. Read a spec fully before starting its part. Don't load all specs into context at once.

**Background, already decided:**
- `PLAN.md`: positioning.
- `ARCHITECTURE.md`: stack and hosting.
- `TEARDOWN.md`: competitor tech.
- `apps/previews/`: the working prototype (builder + compare page). Extend it; don't restart.

## Parts
| # | Spec | Owns (folders) | Depends on |
|---|---|---|---|
| 01 | [Foundation](01-foundation.md) | repo root, `site.config.ts`, workspace | — |
| 02 | [Data and index](02-data-index.md) | `packages/registry` | 01 |
| 03 | [Preview pipeline](03-preview-pipeline.md) | `apps/previews` | 01, 02 |
| 04 | [Compare](04-compare.md) | `apps/site/src/pages/compare`, compare islands, `packages/registry/data/compare.json` | 02, 03, 05 |
| 05 | [Site shell + design system](05-site-shell-design.md) | `apps/site` layout, tokens, UI kit, search, shortlist | 01 |
| 06 | [Landing page](06-landing-page.md) | `apps/site/src/pages/index.astro` + landing sections | 04, 05 |
| 07 | [Library + component pages](07-library-component-pages.md) | `apps/site/src/pages/libraries`, `/c` | 02, 03, 05 |
| 08 | [Blog + WordPress](08-blog-wordpress.md) | `wordpress/`, blog loader, `/blog` | 01, 05 |
| 09 | [SEO + AI readiness](09-seo-ai.md) | sitemap, JSON-LD, llms.txt, OG, robots | 04–08 |
| 10 | [Workflows](10-workflows.md) | `.github/workflows` | 01–03 |
| 12 | [Design review loop](12-design-review-loop.md) | `.overnight/design/`, fixes in `apps/site` | 04–07 |
| 11 | [QA + morning report](11-qa-morning.md) | `tests/`, `.overnight/`, `MORNING.md` | all, **after 12** |

## Lanes (run in parallel where possible)
- **Lane A, data (long-running, in the background):** 01 → 02 → 03 (registry previews, then adapters). Start it as early as possible; it takes hours.
- **Lane B, site:** 05 → 07 → 04 → 06, building against partial data and rebuilding when Lane A finishes more.
- **Lane C, independent:** 08 (WordPress), then 10 (workflows).
- **Final:** 09, then **12 (design review loop against the inspiration, up to 3 rounds per key page)**, then 11.
- **Temporary site name:** "CompareComponents" (from `site.config.ts`; it will be renamed later).

**How the work runs inside this one thread:**
- **The preview pipeline (Part 03) is a background process, not an agent.** Start `pnpm previews:build` in the background (logging to `.overnight/previews.log`; it's resumable). It churns for hours while you build the site.
- **Subagents (native Agent tool, same worktree, same branch)** are allowed for folder-isolated lanes only:
  - one for Part 08 + Part 10 (`wordpress/`, `.github/`)
  - one for Part 03.8's npm/HTML adapters (`apps/previews/adapters/`)

  Give each subagent only its spec file plus this file's ground rules. A subagent may only edit the folders its part owns.
- **No separate worktrees or branches tonight,** so there's nothing to merge.
- **Only you (the orchestrator) run `git commit`.** Subagents never commit; they report back, you verify their acceptance checks, then you commit. This avoids git lock races. Never let two agents edit the same files.

## Ground rules (apply to every part and every subagent)
1. **Resumable.**
   - The checkboxes in each spec are the state.
   - Tick `[x]` only after the part's **Acceptance** checks pass, then commit: `git add -A && git commit -m "<part>.<task>: <what>"`.
   - On restart or context reset, read this file, then each spec's checkboxes, and continue from the first unchecked box in dependency order.
2. **Never block on a human.** If something needs a decision, account, secret, payment or login: use a placeholder, log it under "Needs a human" in `MORNING.md`, and continue.
3. **Time-box.**
   - **Per library** in the pipelines: 10 minutes (registry) or 25 minutes (npm adapter). On timeout: mark `failed` with the reason and continue.
   - **Per task:** about 60 minutes, then take the simplest fallback and log it.
   - **Retries:** never retry the same failing command more than 3 times.
4. **Local only.** No push, PR, deploy, accounts, purchases or emails. Commit locally. No secrets in the repo (`.env.example` holds names only).
5. **Process safety.**
   - Only stop processes you started, by their captured PID. Never kill by name or pattern; other servers and agents share this machine.
   - **Ports:** 4321 (site), 4401 (previews), 8088 (WordPress).
6. **Keep the Mac awake.** First command: `caffeinate -dimsu & echo $! > .overnight/caffeinate.pid`.
7. **Copy is allowed.** Write real, good English (Videntic will improve it later). List generated copy in `content/COPY_NOTES.md`.
8. **Credit and licences.**
   - Every library and component view shows the library name, author, licence and a link back.
   - Previews only for clearly licensed (OSI) sources.
   - A library is never shown restyled under its name, except through the opt-in "Try in my theme" toggle.
9. **Quality over count.** Broken or blank previews are hidden, never shown.
10. **One source of config.** Site name, URLs and origins come from `site.config.ts`. Nothing hard-codes them.

## Verification loop (run after every part)
1. Run the part's **Acceptance** checks exactly as written in its spec.
2. Run `pnpm -r build` (or the relevant package build) and the smoke tests that exist so far (`pnpm test:smoke`).
3. If a check fails: fix it (time-boxed), or mark the task `partial` with a reason in `MORNING.md`. **Never tick a box whose acceptance failed.**
4. Append one line to `MORNING.md` → "Progress": `HH:MM part.task: done | partial (why) | failed (why)`.

## Morning report
Keep `MORNING.md` updated all night. Its structure is defined in [11-qa-morning.md](11-qa-morning.md). Finalise it as the last action, including `git log --oneline` for tonight.

## Out of scope tonight
- Domain, hosting accounts, deploys, pushing.
- The Videntic ↔ WordPress connection (needs a browser login).
- Contacting library authors.
- The judge's questions.
- Anything that costs money.

## Kickoff prompt (for the human to paste)
> Read `docs/specs/00-ORCHESTRATOR.md` and execute it end to end, unattended, following its ground rules exactly. Start with the caffeinate step and Part 01. Read each part's spec before working on it, verify its acceptance checks before ticking, commit after every task, never wait for me, and keep `MORNING.md` updated. If you stop or your context resets, re-read the orchestrator and continue from the first unchecked box.
