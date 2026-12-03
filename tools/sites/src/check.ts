/**
 * Validate every site in `content/`: schema, screenshots present, boxes measured, approved parts
 * with matches, sourced claims, and the canonical JSON format. CI runs the same checks as tests.
 *
 *   bun run check          report problems (exit 1 if any)
 *   bun run check --fix    rewrite every site.json in the canonical format first
 */
import fs from "node:fs";
import { checkSite, formatSite, listSiteSlugs, loadSite, siteFile } from "./content.ts";
import { hasFlag } from "./paths.ts";

const fix = hasFlag(process.argv, "fix");
let problems = 0;
for (const slug of listSiteSlugs()) {
  const site = loadSite(slug);
  const file = siteFile(slug);
  const canonical = formatSite(site);
  if (fs.readFileSync(file, "utf8") !== canonical) {
    if (fix) fs.writeFileSync(file, canonical);
    else {
      problems++;
      console.error(`${slug}: site.json is not in canonical format (run \`bun run check --fix\`)`);
    }
  }
  for (const p of checkSite(site)) {
    problems++;
    console.error(`${p.site}: ${p.message}`);
  }
  const parts = site.screens.flatMap((s) => s.parts);
  const count = (status: string) => parts.filter((p) => p.status === status).length;
  console.log(
    `${slug.padEnd(12)} ${site.screens.length} screens · ${parts.length} parts · ${count("approved")} approved · ${count("draft")} draft · ${count("hidden")} hidden`,
  );
}
if (problems) {
  console.error(`${problems} problem(s)`);
  process.exit(1);
}
