// A blind judging set for people: for each brief, the two arms' builds as A and B in an order drawn
// at random (redrawn if every brief would put the same arm first), each with a desktop (1440×900)
// and phone (390×844) screenshot of the first viewport and the live HTML (fonts inlined, so it
// opens offline). Viewport screenshots only: full-page captures lay fixed bars out mid-page.
// The key (which letter is which arm) goes to a separate file, never into the set.
//   bun run human-set <runDir> <armA> <armB> <setDir> <keyFile>
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { withInlinedFonts } from "./fonts.ts";

const [runDir, armA, armB, setDir, keyFile] = process.argv.slice(2);
if (!runDir || !armA || !armB || !setDir || !keyFile) {
  console.error("usage: bun run human-set <runDir> <armA> <armB> <setDir> <keyFile>");
  process.exit(2);
}
const briefs = JSON.parse(
  readFileSync(resolve(import.meta.dir, "../eval/briefs.json"), "utf8"),
) as Record<string, { prompt: string }>;
const ids = readdirSync(resolve(runDir, armA))
  .filter((f) => f.endsWith(".html"))
  .map((f) => f.replace(/\.html$/, ""))
  .sort();

let flips: boolean[];
do flips = ids.map(() => Math.random() < 0.5);
while (ids.length > 1 && flips.every((f) => f === flips[0]));

const key: Record<string, { A: string; B: string }> = {};
const index: {
  brief: string;
  prompt: string;
  A: Record<string, string>;
  B: Record<string, string>;
}[] = [];
const browser = await chromium.launch();
try {
  for (const [i, brief] of ids.entries()) {
    const order = { A: flips[i] ? armB : armA, B: flips[i] ? armA : armB };
    key[brief] = order;
    const entry = { brief, prompt: briefs[brief]?.prompt ?? "", A: {}, B: {} } as (typeof index)[0];
    for (const label of ["A", "B"] as const) {
      const dir = resolve(setDir, brief, label);
      mkdirSync(dir, { recursive: true });
      const src = readFileSync(resolve(runDir, order[label], `${brief}.html`), "utf8");
      writeFileSync(resolve(dir, "index.html"), await withInlinedFonts(src, "the judging set"));
      for (const [name, size] of [
        ["desktop", { width: 1440, height: 900 }],
        ["phone", { width: 390, height: 844 }],
      ] as const) {
        const page = await browser.newPage({
          viewport: size,
          deviceScaleFactor: name === "phone" ? 2 : 1,
        });
        await page.goto(pathToFileURL(resolve(dir, "index.html")).toString(), {
          waitUntil: "networkidle",
        });
        await page.waitForTimeout(600);
        await page.screenshot({ path: resolve(dir, `${name}.png`) });
        await page.close();
      }
      entry[label] = {
        desktop: `${brief}/${label}/desktop.png`,
        phone: `${brief}/${label}/phone.png`,
        html: `${brief}/${label}/index.html`,
      };
    }
    index.push(entry);
  }
} finally {
  await browser.close();
}
writeFileSync(resolve(setDir, "set.json"), `${JSON.stringify(index, null, 2)}\n`);
mkdirSync(dirname(resolve(keyFile)), { recursive: true });
writeFileSync(
  resolve(keyFile),
  `${JSON.stringify({ run: resolve(runDir), arms: [armA, armB], key }, null, 2)}\n`,
);
console.log(`${ids.length} briefs → ${setDir}; key → ${keyFile}`);
