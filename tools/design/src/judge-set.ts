// Screenshots for a blind pairwise judge: for each brief, the two arms' builds at desktop (first
// viewport and full page) and phone, saved as A and B in an order drawn at random. If every pair
// would put the same arm first, the draw is repeated, so a judge's position bias can't favour one
// arm on every brief. The mapping goes to a separate file the judge never sees.
//   bun run judge-set <runDir> <armA> <armB> <outDir>
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const [runDir, armA, armB, outDir] = process.argv.slice(2);
if (!runDir || !armA || !armB || !outDir) {
  console.error("usage: bun run judge-set <runDir> <armA> <armB> <outDir>");
  process.exit(2);
}
mkdirSync(outDir, { recursive: true });
const briefs = readdirSync(resolve(runDir, armA))
  .filter((f) => f.endsWith(".html"))
  .map((f) => f.replace(/\.html$/, ""));
let flips: boolean[];
do flips = briefs.map(() => Math.random() < 0.5);
while (briefs.length > 1 && flips.every((f) => f === flips[0]));
const mapping: Record<string, Record<"A" | "B", string>> = {};
const browser = await chromium.launch();
try {
  for (const [i, brief] of briefs.entries()) {
    const flip = flips[i];
    const order = { A: flip ? armB : armA, B: flip ? armA : armB };
    mapping[brief] = order;
    for (const [label, arm] of Object.entries(order)) {
      const url = pathToFileURL(resolve(runDir, arm, `${brief}.html`)).toString();
      for (const [vp, size, full] of [
        ["desktop", { width: 1440, height: 900 }, false],
        ["desktop-full", { width: 1440, height: 900 }, true],
        ["phone", { width: 390, height: 844 }, false],
      ] as const) {
        const page = await browser.newPage({ viewport: size });
        await page.goto(url, { waitUntil: "networkidle" });
        await page.waitForTimeout(500);
        await page.screenshot({
          path: resolve(outDir, `${brief}-${label}-${vp}.png`),
          fullPage: full,
        });
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
}
writeFileSync(
  resolve(outDir, "..", `${resolve(outDir).split("/").pop()}-mapping.json`),
  `${JSON.stringify(mapping, null, 2)}\n`,
);
console.log(`${briefs.length} briefs → ${outDir}`);
