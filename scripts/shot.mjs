// Screenshot helper: node scripts/shot.mjs <path> <out.png> [width=1440] [theme=dark] [fullPage=1]
import { createRequire } from "node:module";
const { chromium } = createRequire(new URL("../apps/previews/package.json", import.meta.url))("playwright");
const [, , urlPath, out, width = "1440", theme = "dark", full = "1"] = process.argv;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(width), height: 900 }, deviceScaleFactor: 1 });
if (theme === "light") await page.addInitScript(() => localStorage.setItem("cc:theme", "light"));
await page.goto(new URL(urlPath, "http://127.0.0.1:4321").toString(), { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.screenshot({ path: out, fullPage: full === "1" });
await browser.close();
