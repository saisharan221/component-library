# Benchmark run, 2026-12-03 (playbook 2026-12-03.v1)

Three briefs from `../../briefs.json` (dashboard, settings, pricing), each built twice by the same
model (Claude Sonnet subagents, one HTML file each, sample data):

- **baseline**: only the user's prompt ("… Make it not look AI-generated.").
- **playbook**: the same prompt plus the `get_design_playbook({ pattern })` response, and the
  check CLI as a stand-in for `check_design`. `find_references` / `get_site` were not reachable,
  so references came from the model's memory.

Re-score: `bun run bench eval/runs/2026-12-03`.

| Brief | Arm | check fails | check warns | Blind judge pick |
| --- | --- | ---: | ---: | --- |
| dashboard | baseline | 4 | 8 | |
| dashboard | playbook | 1 | 2 | ✓ (medium-high) |
| settings | baseline | 2 | 3 | |
| settings | playbook | 0 | 2 | ✓ (high) |
| pricing | baseline | 4 | 8 | |
| pricing | playbook | 0 | 1 | ✓ (high) |

The playbook dashboard's one fail (`overflow`: crushed table cells on phone) comes from a detector
added after the run, prompted by the blind judge.

Observations:
- All three baseline builds converged on the same "tasteful" look: warm paper background, serif
  display (Fraunces / Newsreader), mono uppercase labels, one burnt-orange accent, an italic
  accented word in the headline. Good-looking, but the same look three times.
- The playbook builds led with the job (SLA queue with Assign; all settings sections on one page;
  a comparison table plus a timeline of when each plan detects an outage).

Limits: n = 3 briefs, one build per arm, one judge (same model family as the builders, blind to
arm), screenshots only (no interaction). The playbook arm iterated against the same checker, so
its check numbers are biased; the judge pick is the more independent signal. Dark mode and
non-default states were not audited.
