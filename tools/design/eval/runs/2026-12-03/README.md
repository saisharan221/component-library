# Benchmark run, 2026-12-03

Three briefs from `../../briefs.json` (dashboard, settings, pricing), built by the same model
(Claude Sonnet subagents, one HTML file each, sample data) in three arms:

- **baseline**: only the user's prompt ("… Make it not look AI-generated.").
- **playbook**: the prompt plus the `get_design_playbook({ pattern })` response and the check
  CLI. `find_references` didn't exist yet, so references came from the model's memory.
- **playbook-refs**: the full loop against a local Kesai MCP (Postgres with the published
  site teardowns): `get_design_playbook` → `find_references` → build → audit → `check_design`
  with the chosen `site/screen` references, until no fails. The reference images weren't
  reachable for most screens (not yet published to R2), so agents worked from the
  why-it-works notes and measured specs. No component catalog was loaded locally.

Re-score: `bun run bench eval/runs/2026-12-03` (same checks for every arm, no references).

| Brief | Arm | check fails | check warns | Blind ranking (3-way) |
| --- | --- | ---: | ---: | --- |
| dashboard | baseline | 4 | 8 | 3rd |
| dashboard | playbook | 1 | 2 | 2nd |
| dashboard | playbook-refs | 0 | 4 | **1st** (medium) |
| settings | baseline | 2 | 3 | 3rd |
| settings | playbook | 0 | 2 | **1st** (medium) |
| settings | playbook-refs | 0 | 1 | 2nd |
| pricing | baseline | 4 | 7 | 3rd |
| pricing | playbook | 0 | 1 | **1st** (medium) |
| pricing | playbook-refs | 0 | 2 | 2nd |

An earlier 2-way blind judgement (baseline vs playbook) picked the playbook build 3/3.

Observations:
- Baseline builds converged on one look: warm paper, serif display, mono uppercase labels,
  one burnt-orange accent, an italic accented headline word. Last in every ranking.
- Real references didn't clearly beat memory references at this sample size; both beat the
  baseline every time. The judge noted references-arm defects the checker missed (an
  overlapping plan card and a comparison table cut off inside its phone scroll container).

Limits: n = 3 briefs, one build per arm, one judge (same model family as the builders, blind to
arm), screenshots only. Playbook arms iterated against the same checker, so their check numbers
are biased; the blind rankings are the more independent signal.
