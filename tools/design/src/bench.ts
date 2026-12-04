// With/without benchmark: score every <arm>/<brief>.html under a runs directory the same way.
//   bun run bench <runsDir> [--shots]      e.g. runs/baseline/dashboard.html, runs/playbook/dashboard.html
// Prints a Markdown table (fails, warns, top failing checks per arm × brief) and writes results.json.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { checkDesign } from "../../../apps/mcp/src/design/checks.ts";
import { capture } from "./render.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { shots: { type: "boolean", default: false } },
});
const dir = positionals[0];
if (!dir) {
  console.error("usage: bun run bench <runsDir> [--shots]");
  process.exit(2);
}
const briefs = JSON.parse(
  readFileSync(resolve(import.meta.dir, "../eval/briefs.json"), "utf8"),
) as Record<string, { pattern: string; mode: string }>;
const arms = readdirSync(dir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);
const rows: {
  brief: string;
  arm: string;
  fail: number;
  warn: number;
  fails: string[];
  warns: string[];
}[] = [];
for (const [brief, b] of Object.entries(briefs)) {
  for (const arm of arms) {
    const file = resolve(dir, arm, `${brief}.html`);
    if (!existsSync(file)) continue;
    const caps = await capture(file, {
      viewports: ["desktop", "tablet", "phone"],
      themes: ["light"],
      screenshotDir: values.shots ? resolve(dir, arm) : undefined,
      name: brief,
    });
    const r = checkDesign({
      audits: caps.map((c) => c.audit),
      console: [...new Set(caps.flatMap((c) => c.console))].slice(0, 10),
      pattern: b.pattern as never,
      mode: b.mode as never,
    });
    const pick = (s: string) => r.findings.filter((f) => f.status === s).map((f) => f.id);
    rows.push({
      brief,
      arm,
      fail: r.summary.fail,
      warn: r.summary.warn,
      fails: pick("fail"),
      warns: pick("warn"),
    });
  }
}
writeFileSync(resolve(dir, "results.json"), `${JSON.stringify(rows, null, 2)}\n`);
console.log("| Brief | Arm | Fail | Warn | Failing checks |\n| --- | --- | ---: | ---: | --- |");
for (const r of rows)
  console.log(`| ${r.brief} | ${r.arm} | ${r.fail} | ${r.warn} | ${r.fails.join(", ") || "—"} |`);
