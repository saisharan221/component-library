# @cc/design-tool

Local harness for Kesai's design workflow (`get_design_playbook` / `check_design` on the MCP
server). It renders pages in Chromium (Playwright), runs the same audit script agents run
(`apps/mcp/src/design/audit.ts`) and scores it with the same code `check_design` uses
(`apps/mcp/src/design/checks.ts`). Nothing here is deployed.

```bash
bunx playwright install chromium                     # once
bun run check page.html --pattern dashboard --mode platform [--json] [--themes light,dark]
bun run check http://localhost:3000/design --mode website --themes light,dark \
  --theme-key cc:theme --viewports desktop,768x1024,phone   # theme from localStorage, any WxH
bun run calibrate                                    # re-record apps/mcp/src/design/fixtures
bun run bench eval/runs/<date> --shots               # with/without comparison
bun run demos                                        # kesai.dev/design tell demos (eval/tell-demos.html)
DATABASE_URL=… bun run mcp get_design_playbook '{"pattern":"settings"}'   # the MCP tools, in-process
DATABASE_URL=… bun run mcp check_design '{"pattern":"settings"}' --render page.html
bun run judge-set eval/runs/<date> baseline kesai <outDir>   # blind A/B screenshots for a judge
bun run human-set eval/runs/<date> baseline kesai <setDir> <keyFile>   # blind set for people; key kept apart
bun run publish-builds eval/runs/<date> baseline kesai       # builds → kesai.dev/design (fonts inlined)
```

- `check` exits 1 when any check fails, so it can gate a PR (`--json` for machine output).
  `--theme-key` is for sites that pick their theme from localStorage rather than the OS setting
  (kesai.dev uses `cc:theme`); `--viewports` takes presets or any `WIDTHxHEIGHT`.
- `calibrate` renders `eval/screens/*.html` (strong screens that must not be flagged, known
  slop that must be) and rewrites the fixtures the MCP unit tests use. Commit the fixture diff
  with the change that caused it.
- `bench` scores every `<arm>/<brief>.html` in a runs folder with `eval/briefs.json`.
- `mcp` calls the MCP tools in-process, as a connected agent would, against a database with the
  published site teardowns (no OAuth). `--render` adds the audits and console errors of a page, so
  `check_design` resolves references exactly as the hosted server does. Benchmark agents use it.
- `publish-builds` copies a run's builds to the web app for /design's live frames. It changes only
  font delivery: Google Fonts links become inline, subset data URIs. A test checks the rest is
  byte for byte.

Calibration screens use invented companies and data; keep it that way (no real customers,
no screenshots of other people's work).

## Coverage vs Impeccable's deterministic rules

| Impeccable rules                                                                                                                                           | `check_design`                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| design-system-* (vs DESIGN.md)                                                                                                                             | `spec-*` against committed specs or real references' measured specs                                                                                                               |
| kicker-above-heading, numbered-section-labels, hero-eyebrow-chip                                                                                           | `eyebrow`, `badges`                                                                                                                                                               |
| side-tab, border-accent-on-rounded                                                                                                                         | `accent-stripe`                                                                                                                                                                   |
| gpt-thin-border-wide-shadow, nested-cards                                                                                                                  | `carded`, `nested-frames`                                                                                                                                                         |
| codex-grid-background, repeating-stripes-gradient, pulsing-dot, marquee, blinking-cursor                                                                   | `pattern-bg`                                                                                                                                                                      |
| radial-halo, radial-spotlight-glow, dark-glow, ai-color-palette, gradient-text                                                                             | `glow`, `purple-gradient`, `gradient-text`, `accent-count`                                                                                                                        |
| cream-palette, italic-serif-display, overused-font                                                                                                         | `tasteful-default`, `default-kit`                                                                                                                                                 |
| hard-offset-shadow, monotonous-spacing                                                                                                                     | `uniform-shape`, `spacing-scale`                                                                                                                                                  |
| undersized-ui-text, tiny-text, low-contrast, gray-on-color                                                                                                 | `min-text-size`, `contrast`                                                                                                                                                       |
| straggler, skipped-heading, heading-rhythm, tight-leading, wide-tracking, all-caps-body, justified-text, bounce-easing, cramped-padding, organic-clip-path | `headings`, `type-details`, `polish`                                                                                                                                              |
| oversized-h1, body-text-viewport-edge, edge-flush-cards, line-length, text-overflow, content-hidden-at-rest                                                | `type-details`, `overflow`, `text-economy`, `motion`                                                                                                                              |
| **text-occlusion**                                                                                                                                         | `overlap`: text sampled with `elementFromPoint` on every line (page scrolled in half-viewport steps), plus in-flow cards/controls that collide and joined cards with offset edges |
| **clipped-overflow-container**                                                                                                                             | `clipping`: text cut by `overflow: hidden/clip` without ellipsis/line-clamp/fade/show-more; tables in a sideways scroller with no visible cue                                     |
| broken-image                                                                                                                                               | `images` (also stretched images; heavy crops warn)                                                                                                                                |
| **script-error**                                                                                                                                           | `console-errors`: the agent's console errors (`console` input) and HTTP ≥400 requests from Resource Timing                                                                        |
| em-dash-overuse, marketing-buzzword, aphoristic-cadence, theater-slop-phrase, repeated-container-text                                                      | `hype-copy`, `subtitle-stack` (last two partial)                                                                                                                                  |
| glassmorphism, over-round, identical-card-grids, hero-metric-layout                                                                                        | `glass`, `uniform-shape`, `card-row`, `summary-above-work`                                                                                                                        |
| **Not covered**                                                                                                                                            | shape-assembled-illustration, sketchy-svg, buried-raster                                                                                                                          |

What `overlap` deliberately ignores: open menus, dialogs, popovers, tooltips and toasts; avatar
stacks; rotated/3D compositions; absolutely positioned layers that don't cover text; backdrops
(full-bleed bands, a larger box fully containing a smaller one); identical sheets stacked on
purpose; `aria-hidden` decoration; washes under 30% opacity. Fixed/sticky bars only count where
they can never scroll away (top bar at scroll 0, bottom bar at the end of the page).
