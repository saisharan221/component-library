// Part 12 sheets: capture one of our pages (dark, 1440×900 above the fold, 390×844, full page)
// and compose it beside its reference screenshots into .overnight/design/<name>-round<N>.png.
//   node scripts/design-sheet.mjs <name> <round> <path> <ref.png> [ref.png …] [--landing]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { SITE_URL } from "../site.config.ts";

const { chromium } = createRequire(new URL("../apps/previews/package.json", import.meta.url))("playwright");
const args = process.argv.slice(2);
const landing = args.includes("--landing");
const extra = (args.find((a) => a.startsWith("--extra="))?.slice(8) ?? "").split(",").filter(Boolean);
const [name, round, urlPath, ...refs] = args.filter((a) => !a.startsWith("--"));
const out = path.resolve(".overnight/design");
fs.mkdirSync(out, { recursive: true });
const base = path.join(out, `${name}-r${round}`);
const url = new URL(urlPath, SITE_URL.replace("localhost", "127.0.0.1")).toString();

const browser = await chromium.launch();
async function capture(width, height, file, { full = false, act, target = url } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.goto(target, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  if (act) await act(page);
  await page.screenshot({ path: file, fullPage: full });
  await page.close();
  return file;
}
const shots = [
  ["Ours · 1440 dark", await capture(1440, 900, `${base}-desktop.png`)],
  ["Ours · 390 dark (actual phone width; grey around it is the sheet, not the page)", await capture(390, 844, `${base}-phone.png`)],
];
if (landing) {
  shots.push([
    "Hover a floating tile",
    await capture(1440, 900, `${base}-hover.png`, {
      act: async (p) => {
        await p.hover('[data-tile="date"]');
        await p.waitForTimeout(600);
      },
    }),
  ]);
  shots.push([
    "After Open all (stage)",
    await capture(1440, 900, `${base}-openall.png`, {
      act: async (p) => {
        await p.locator("[data-open-all]").first().scrollIntoViewIfNeeded();
        await p.locator("[data-open-all]").first().click();
        await p.waitForTimeout(3500);
      },
    }),
  ]);
}
for (const [i, p] of extra.entries()) shots.push([`Ours · ${p}`, await capture(1440, 900, `${base}-extra${i}.png`, { target: new URL(p, url).toString() })]);
await capture(1440, 900, `${base}-full.png`, { full: true });

const img = (f) => `data:image/png;base64,${fs.readFileSync(f).toString("base64")}`;
const cell = (label, f, cls = "") => `<figure class="${cls}"><figcaption>${label}</figcaption><img src="${img(f)}"></figure>`;
const html = `<!doctype html><html><head><style>
  body{margin:0;background:#1a1a1a;color:#eee;font:600 22px system-ui;padding:24px}
  h1{font-size:30px;margin:0 0 18px} .grid{display:grid;grid-template-columns:repeat(2,1fr);gap:20px;align-items:start}
  figure{margin:0;background:#000;border-radius:10px;overflow:hidden} figcaption{padding:10px 14px;background:#2a2a2a}
  img{display:block;width:100%} .phone{background:#1a1a1a} .phone img{width:390px;margin:auto;outline:2px solid #555} .ref figcaption{background:#3a2a10}
</style></head><body><h1>${name} · round ${round} · ours (left/top) vs references (orange labels)</h1><div class="grid">
${shots.map(([l, f]) => cell(l, f, l.includes("390") ? "phone" : "")).join("")}
${refs.map((r) => cell("Reference · " + path.basename(r, ".png"), r, "ref")).join("")}
</div></body></html>`;
const sheetHtml = `${base}-sheet.html`;
fs.writeFileSync(sheetHtml, html);
const page = await browser.newPage({ viewport: { width: 2400, height: 1200 } });
await page.goto(`file://${sheetHtml}`);
const sheet = path.join(out, `${name}-round${round}.png`);
await page.screenshot({ path: sheet, fullPage: true });
await browser.close();
fs.rmSync(sheetHtml);
console.log(sheet);
