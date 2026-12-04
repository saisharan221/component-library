# Proof build, 2026-12-04 (playbook v3.5)

One With Kesai build, used to test playbook v3.5. It isn't part of any blind vote.

- **Brief:** the dashboard brief from `../../briefs.json`, plus the direction "soft, very rounded, calm".
- **Agent:** one Claude Sonnet agent with only the user's prompt, the MCP's connect-time
  instructions and the real tools through `bun run mcp`.
- **Result:** it looped until `check_design` reported no failure (0 fail, 3 warn, 52 pass). Nobody
  edited it. The agent chose periwinkle (#4a5fd0) as its accent.

`kesai/dashboard-soft.html` is the agent's file as written.

## On /design: one build, any palette

`apps/web/public/media/design/builds/palette/dashboard.html` is this build, changed by us in exactly
four ways:

1. **Fonts:** inlined, as for every live build.
2. **Colours:** every colour value, plus the few hard-coded blues in its markup and scripts, moved
   into CSS variables. There are five palettes (tangerine, ink, Kesai cobalt, berry and the agent's
   periwinkle), with tangerine shown first.
3. **Chart:** it reads its colours from those variables, so it redraws in the chosen palette.
4. **Palette messages:** a small listener takes the palette chosen on /design, only from its parent
   page and only by name from the list.

Layout, type, copy and data are unchanged.
