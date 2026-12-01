// Part 11.3: screenshots of the key pages in dark and light at 1440, plus dark at 390,
// into .overnight/screens/. Above-the-fold captures (what a reviewer sees first).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { SITE_URL } from "../site.config.ts";

const { chromium } = createRequire(new URL("../apps/previews/package.json", import.meta.url))("playwright");
const out = path.resolve(".overnight/screens");
fs.mkdirSync(out, { recursive: true });
const base = SITE_URL.replace("localhost", "127.0.0.1");
const firstPost = fs.readdirSync("apps/site/dist/blog", { withFileTypes: true }).find((d) => d.isDirectory() && d.name !== "media")?.name;
const pages = [
  ["landing", "/"],
  ["compare-index", "/compare"],
  ["compare-date-picker", "/compare/date-picker"],
  ["compare-text-effect", "/compare/text-effect"],
  ["libraries", "/libraries"],
  ["library-aceternity", "/libraries/aceternity"],
  ["component", "/c/magicui/hyper-text-demo"],
  ["blog", "/blog"],
  ["post", `/blog/${firstPost}`],
];
const browser = await chromium.launch();
const list = [];
for (const [theme, width, height] of [["dark", 1440, 900], ["light", 1440, 900], ["dark", 390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width < 500 ? 2 : 1 });
  if (theme === "light") await ctx.addInitScript(() => localStorage.setItem("cc:theme", "light"));
  for (const [name, p] of pages) {
    const page = await ctx.newPage();
    await page.goto(base + p, { waitUntil: "networkidle" });
    await page.waitForTimeout(1800);
    const file = `${name}-${theme}-${width}.png`;
    await page.screenshot({ path: path.join(out, file) });
    list.push(file);
    await page.close();
  }
  await ctx.close();
}
await browser.close();
fs.writeFileSync(path.join(out, "index.txt"), list.join("\n") + "\n");
console.log(`${list.length} screenshots in ${out}`);
