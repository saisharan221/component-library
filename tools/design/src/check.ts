// CLI: render a page, audit it and score it with check_design's own logic.
//   bun run check <file|url> [--pattern dashboard] [--mode platform] [--specs specs.json]
//                 [--themes light,dark] [--viewports desktop,phone] [--json] [--shots dir]
// Exit code 1 when any check fails, so it can gate a PR.
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  type CheckInput,
  checkDesign,
  renderCheckResult,
} from "../../../apps/mcp/src/design/checks.ts";
import { capture, type Theme, type ViewportName } from "./render.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    pattern: { type: "string" },
    mode: { type: "string" },
    specs: { type: "string" },
    themes: { type: "string", default: "light" },
    viewports: { type: "string", default: "desktop,tablet,phone" },
    exception: { type: "string", multiple: true },
    primary: { type: "string" },
    json: { type: "boolean", default: false },
    shots: { type: "string" },
  },
});

const target = positionals[0];
if (!target) {
  console.error("usage: bun run check <file|url> [--pattern p] [--mode platform|website] [--json]");
  process.exit(2);
}
const caps = await capture(target, {
  viewports: values.viewports?.split(",") as ViewportName[],
  themes: values.themes?.split(",") as Theme[],
  screenshotDir: values.shots,
  name: "check",
});
const input: CheckInput = {
  audits: caps.map((c) => c.audit),
  pattern: values.pattern as CheckInput["pattern"],
  mode: values.mode as CheckInput["mode"],
  specs: values.specs ? JSON.parse(readFileSync(values.specs, "utf8")) : undefined,
  exceptions: values.exception,
  primaryAction: values.primary,
};
const result = checkDesign(input);
console.log(values.json ? JSON.stringify(result, null, 2) : renderCheckResult(result));
process.exit(result.summary.exitCode);
