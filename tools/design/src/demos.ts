// Render the /design tells demo: every `.demo` in eval/tell-demos.html (one small UI fragment,
// drawn as the AI default and as the fix) to apps/web/public/media/design/demo-<id>.webp.
//   bun run demos
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import sharp from "sharp";

const root = resolve(import.meta.dir, "..");
const out = resolve(root, "../../apps/web/public/media/design");
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 720, height: 900 },
    deviceScaleFactor: 2,
  });
  await page.goto(pathToFileURL(resolve(root, "eval/tell-demos.html")).toString(), {
    waitUntil: "networkidle",
  });
  const ids = await page.$$eval(".demo", (els) => els.map((e) => e.id));
  for (const id of ids) {
    const png = await page.locator(`#${id}`).screenshot({ omitBackground: true });
    await sharp(png)
      .webp({ quality: 82 })
      .toFile(resolve(out, `demo-${id}.webp`));
  }
  console.log(`${ids.length} demo images → ${out}`);
} finally {
  await browser.close();
}
