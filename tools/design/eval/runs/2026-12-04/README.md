# Benchmark run, 2026-12-04

The 2026-12-03 run's prompt-only builds compared with a fresh With Kesai arm, built and checked with
the current playbook (`2026-12-03.v2`) and the combined checker: overlap, clipping, images and
console errors, added in #51.

- **baseline**: the 2026-12-03 prompt-only builds, copied byte for byte (a test checks this). Each
  was built from the user's prompt alone ("… Make it not look AI-generated.").
- **kesai**: rebuilt on 4 Dec by the same model (Claude Sonnet subagents, one HTML file each,
  sample data), with the same briefs and last line (`../../briefs.json`). Each agent saw only:
  - the user's prompt;
  - the MCP's connect-time instructions;
  - the real MCP tools, run in-process with `bun run mcp`: `get_design_playbook`,
    `find_references` against the published site teardowns, and `check_design --render`, which
    resolves the agent's `site/screen` references exactly as the hosted server does.

  The agents iterated until `check_design` reported no failure, and were told not to read the
  other arms. Nobody edited their files afterwards.

## Results

Re-score with `bun run bench eval/runs/2026-12-04`. Every arm gets the same checks, with no
references or exceptions.

| Brief | Arm | check fails | check warns | Blind pick |
| --- | --- | ---: | ---: | --- |
| dashboard | baseline | 4 | 8 | **preferred** (high) |
| dashboard | kesai | 0 | 3 | |
| settings | baseline | 2 | 3 | **preferred** (low) |
| settings | kesai | 0 | 3 | |
| pricing | baseline | 5 | 8 | **preferred** (medium) |
| pricing | kesai | 0 | 1 | |

References the agents chose:
- dashboard: `grafana/dashboard`, `plausible/dashboard`, `umami/overview`
- settings: `hoppscotch/settings`, `stripe/checkout-demo`
- pricing: `cal-com/pricing`, `umami/pricing`, `rallly/pricing`

None of the agents opened the reference images. They worked from the notes and specs.

## Judge

One Claude Sonnet subagent compared each pair from three screenshots per build: the desktop first
viewport, the desktop full page and the phone. Screenshots were labelled A and B, made by `bun run
judge-set`; the order was drawn at random, and redrawn if every pair put the same arm first. The
judge was not told which build was which, or that a tool was involved. It was asked to judge "as
a senior product designer: does it do the job for that user, does it look considered rather than
templated or generated, hierarchy, type, spacing and readability on desktop and phone, anything
broken". Its verdicts, reasons and the A/B mapping are in `judge.json`.

The judge preferred the prompt-only build for all three briefs:
- **What it rewarded:** the editorial voice of the cream and serif builds (a headline that states
  the situation, an annotated chart, an uptime strip).
- **What it held against the Kesai builds:** they read as "competent but generic".
- **Defects it named that `check_design` did not flag:**
  - a truncated name and chart labels running into the edge (dashboard);
  - a sticky save bar crossing the members list (settings).

This reverses the 2026-12-03 run, where a three-way judgement ranked a playbook arm first for
every brief.

## Limits

- **Sample size.** Three briefs, one build per arm and one judge per run, from the same model
  family as the builders. Two runs disagree, so treat each as an anecdote.
- **Check counts.** The Kesai arm iterated against the checker, so its check counts lean its way.
- **Judge.** It saw still screenshots only (no interaction), and at most one theme.
- **States.** The agents built extra states (loading, empty, error, yearly pricing), but only the
  default view was checked and judged.
