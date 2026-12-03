// Open-state thumbnails for overlay components (date pickers, comboboxes, selects, menus, dialogs…).
// A closed date picker or dialog is just a button; the comparison people want is the open overlay.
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
  "date-range-picker",
  "combobox",
  "select",
  "dropdown-menu",
  "popover",
  "command-menu",
  "dialog",
  "drawer",
]);
// Modals are centred in the viewport (fixed, inset 0), so the frame height decides where they
// land. A shorter frame keeps the panel in the middle with even backdrop above and below.
// Command palettes open as centred modals too.
const MODAL_TYPES = new Set(["dialog", "drawer", "command-menu"]);
const WIDTH = 1024;
const MAX_H = 900;
const MODAL_H = 540;
const MODAL_PAD = 48;
const MODAL_MIN_H = 420;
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

/** The open modal panel inside the preview frame, if any: its top and bottom in frame pixels. */
function findOpenModal() {
  const full = (r) => r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9;
  let box = null;
  for (const el of document.querySelectorAll(
    '[role="dialog"], [role="alertdialog"], dialog[open], [data-state="open"]',
  )) {
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    // Skip triggers and small popups (too small), and backdrops/positioners (the whole frame).
    if (r.width <= 120 || r.height <= 80 || full(r)) continue;
    if (style.visibility === "hidden" || style.display === "none" || style.opacity === "0")
      continue;
    box = box
      ? { top: Math.min(box.top, r.top), bottom: Math.max(box.bottom, r.bottom) }
      : { top: r.top, bottom: r.bottom };
  }
  return box && { top: Math.max(0, box.top), bottom: Math.min(innerHeight, box.bottom) };
}

async function capture(rel, dark, type) {
  const modal = MODAL_TYPES.has(type);
  const frameHeight = modal ? MODAL_H : MAX_H;
  const page = await browser.newPage({
    viewport: { width: WIDTH, height: frameHeight },
    deviceScaleFactor: 2,
  });
  try {
    await page.setContent(`<!doctype html><html><body style="margin:0;background:#000">
      <iframe id="f" src="${origin}/${rel}${dark ? "?mode=dark" : ""}" style="display:block;width:${WIDTH}px;height:${frameHeight}px;border:0"></iframe>
      <script>
        window.__h = 0; window.__ready = false;
        addEventListener("message", (e) => { if (e.data?.type === "cmp:height") __h = e.data.height; if (e.data?.type === "cmp:ready") __ready = true; });
      </script></body></html>`);
    await page.waitForFunction(() => window.__ready, null, { timeout: 8000 });
    const closed = await page.evaluate(() => window.__h);
    // Modals: the reported height can miss a panel (portals, fixed layers), so also look inside
    // the frame for an open dialog. The frame is cross-origin to this wrapper page, so ask
    // Playwright for its execution context rather than reading contentDocument.
    const frame = modal ? await (await page.$("#f"))?.contentFrame() : null;
    const modalBox = () => (frame ? frame.evaluate(findOpenModal).catch(() => null) : null);
    const before = await modalBox();
    await page.evaluate(() =>
      document.getElementById("f").contentWindow.postMessage({ type: "cmp:open" }, "*"),
    );
    await page.waitForTimeout(900);
    const height = await page.evaluate(() => window.__h);
    const grew = Boolean(height) && height > closed + 24;
    if (!modal) {
      if (!grew) return null; // nothing opened (or it isn't an overlay)
      const clip = Math.min(Math.max(height + 48, 120), MAX_H); // popovers often sit just past the reported bottom
      const png = await page.screenshot({ clip: { x: 0, y: 0, width: WIDTH, height: clip } });
      return { png, height };
    }
    const after = await modalBox();
    // Only a panel that appeared on cmp:open counts (not, say, an expanded section in the demo).
    const box =
      after && (!before || after.top !== before.top || after.bottom !== before.bottom)
        ? after
        : null;
    if (!grew && !box) return null;
    const modalBottom = box?.bottom ?? 0;
    // Even backdrop above and below the panel, at least MODAL_PAD, never past the frame.
    const below = Math.max(MODAL_PAD, box?.top ?? 0);
    const clip = Math.round(
      Math.min(frameHeight, Math.max((height || 0) + MODAL_PAD, modalBottom + below, MODAL_MIN_H)),
    );
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: WIDTH, height: clip } });
    return { png, height: clip };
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
    const dark = await capture(it.path, true, it.componentType);
    const light = dark && (await capture(it.path, false, it.componentType));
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
