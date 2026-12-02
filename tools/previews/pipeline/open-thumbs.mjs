// Open-state thumbnails for overlay components (date pickers, comboboxes, selects, menus…).
// A closed date picker is just a button; the comparison people want is the open calendar.
// Works with already-built previews: each one is loaded in an iframe on a wrapper page, which
// sends the bridge's existing `cmp:open` message and captures the result at the gate's geometry.
// Writes <item>-open-{light,dark}.webp, their card versions, and dist/<lib>/open.json heights.
//   node pipeline/open-thumbs.mjs [--force]
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";
import { makeCard } from "./cards.mjs";

const DIST = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../dist");
const OVERLAY_TYPES = new Set([
  "date-picker",
  "combobox",
  "select",
  "dropdown-menu",
  "popover",
  "command-menu",
]);
const WIDTH = 1024;
const MAX_H = 900;
const force = process.argv.includes("--force");
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".json": "application/json",
};

const server = http.createServer((req, res) => {
  const file = path.normalize(
    path.join(DIST, decodeURIComponent(new URL(req.url, "http://x").pathname)),
  );
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory())
    return void res.writeHead(404).end();
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();

async function capture(rel, dark) {
  const page = await browser.newPage({
    viewport: { width: WIDTH, height: MAX_H },
    deviceScaleFactor: 2,
  });
  try {
    await page.setContent(`<!doctype html><html><body style="margin:0;background:#000">
      <iframe id="f" src="${origin}/${rel}${dark ? "?mode=dark" : ""}" style="display:block;width:${WIDTH}px;height:${MAX_H}px;border:0"></iframe>
      <script>
        window.__h = 0; window.__ready = false;
        addEventListener("message", (e) => { if (e.data?.type === "cmp:height") __h = e.data.height; if (e.data?.type === "cmp:ready") __ready = true; });
      </script></body></html>`);
    await page.waitForFunction(() => window.__ready, null, { timeout: 8000 });
    const closed = await page.evaluate(() => window.__h);
    await page.evaluate(() =>
      document.getElementById("f").contentWindow.postMessage({ type: "cmp:open" }, "*"),
    );
    await page.waitForTimeout(900);
    const height = await page.evaluate(() => window.__h);
    if (!height || height <= closed + 24) return null; // nothing opened (or it isn't an overlay)
    const clip = Math.min(Math.max(height + 48, 120), MAX_H); // popovers often sit just past the reported bottom
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: WIDTH, height: clip } });
    return { png, height };
  } catch {
    return null;
  } finally {
    await page.close();
  }
}

const manifest = JSON.parse(fs.readFileSync(path.join(DIST, "manifest.json"), "utf8"));
let made = 0;
let skipped = 0;
for (const [lib, m] of Object.entries(manifest.libraries)) {
  const items = Object.entries(m.items).filter(([, it]) => OVERLAY_TYPES.has(it.componentType));
  if (!items.length) continue;
  const sidecar = path.join(DIST, lib, "open.json");
  const open = fs.existsSync(sidecar) ? JSON.parse(fs.readFileSync(sidecar, "utf8")) : {};
  for (const [name, it] of items) {
    if (!force && name in open) continue;
    const base = path.join(DIST, it.thumbs.dark.replace(/-dark\.webp$/, ""));
    const dark = await capture(it.path, true);
    const light = dark && (await capture(it.path, false));
    if (!dark || !light) {
      open[name] = null;
      skipped++;
      continue;
    }
    for (const [mode, shot] of [
      ["dark", dark],
      ["light", light],
    ]) {
      await sharp(shot.png)
        .resize({ width: 1280, withoutEnlargement: true })
        .webp({ quality: 86, smartSubsample: true })
        .toFile(`${base}-open-${mode}.webp`);
      await makeCard(shot.png, `${base}-open-card-${mode}.webp`);
    }
    open[name] = { height: dark.height };
    made++;
  }
  fs.writeFileSync(sidecar, JSON.stringify(open));
}
await browser.close();
server.close();
console.log(`open-state thumbnails: ${made} made, ${skipped} did not open`);
