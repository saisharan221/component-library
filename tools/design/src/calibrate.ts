// Re-record the calibration fixtures used by apps/mcp tests, then print expected vs actual.
//   bun run calibrate            (renders tools/design/eval/screens/*.html in Chromium)
// Commit the updated apps/mcp/src/design/fixtures/audits/*.json with the change that caused them.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { checkDesign } from "../../../apps/mcp/src/design/checks.ts";
import { capture } from "./render.ts";

const root = resolve(import.meta.dir, "..");
const fixtures = resolve(root, "../../apps/mcp/src/design/fixtures");
const cases = JSON.parse(readFileSync(resolve(fixtures, "calibration.json"), "utf8")) as Record<
  string,
  {
    pattern: string;
    mode: string;
    theme?: "light" | "dark";
    mustFail?: string[];
    mustWarn?: string[];
    exceptions?: string[];
    specs?: Record<string, unknown>;
  }
>;
mkdirSync(resolve(fixtures, "audits"), { recursive: true });

let bad = 0;
for (const [name, c] of Object.entries(cases)) {
  const caps = await capture(resolve(root, "eval/screens", `${name}.html`), {
    viewports: ["desktop", "phone"],
    themes: [c.theme ?? "light"],
  });
  for (const cap of caps) {
    // Strip the machine-specific file URL so fixtures are stable across checkouts.
    const audit = JSON.parse(cap.audit);
    audit.url = `${name}.html`;
    writeFileSync(
      resolve(fixtures, "audits", `${name}.${cap.viewport}.json`),
      `${JSON.stringify(audit)}\n`,
    );
  }
  const r = checkDesign({
    audits: caps.map((x) => x.audit),
    pattern: c.pattern as never,
    mode: c.mode as never,
    exceptions: c.exceptions,
    specs: c.specs as never,
  });
  const fails = r.findings.filter((f) => f.status === "fail").map((f) => f.id);
  const warns = r.findings.filter((f) => f.status === "warn").map((f) => f.id);
  const missed = [
    ...(c.mustFail ?? []).filter((id) => !fails.includes(id)),
    ...(c.mustWarn ?? []).filter((id) => !fails.includes(id) && !warns.includes(id)),
  ];
  const ok = c.mustFail || c.mustWarn ? missed.length === 0 : fails.length === 0;
  if (!ok) bad++;
  console.log(
    `${ok ? "ok  " : "BAD "} ${name.padEnd(20)} fail: ${fails.join(", ") || "none"} | warn: ${warns.join(", ") || "none"}${missed.length ? ` | MISSED: ${missed.join(", ")}` : ""}`,
  );
}
// Format like the rest of the repo so fixture diffs are reviewable field by field.
Bun.spawnSync(["bunx", "biome", "format", "--write", resolve(fixtures, "audits")], {
  cwd: resolve(root, "../.."),
});
process.exit(bad ? 1 : 0);
