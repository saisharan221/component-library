# @cc/design-tool

Local harness for Kesai's design workflow (`get_design_playbook` / `check_design` on the MCP
server). It renders pages in Chromium (Playwright), runs the same audit script agents run
(`apps/mcp/src/design/audit.ts`) and scores it with the same code `check_design` uses
(`apps/mcp/src/design/checks.ts`). Nothing here is deployed.

```bash
bunx playwright install chromium                     # once
bun run check page.html --pattern dashboard --mode platform [--json] [--themes light,dark]
bun run calibrate                                    # re-record apps/mcp/src/design/fixtures
bun run bench eval/runs/<date> --shots               # with/without comparison
```

- `check` exits 1 when any check fails, so it can gate a PR (`--json` for machine output).
- `calibrate` renders `eval/screens/*.html` (strong screens that must not be flagged, known
  slop that must be) and rewrites the fixtures the MCP unit tests use. Commit the fixture diff
  with the change that caused it.
- `bench` scores every `<arm>/<brief>.html` in a runs folder with `eval/briefs.json`.

Calibration screens use invented companies and data; keep it that way (no real customers,
no screenshots of other people's work).
