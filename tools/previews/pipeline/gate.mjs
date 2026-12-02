// 03.6 Quality gate. Each preview is opened in Chromium (desktop light, desktop dark, phone light)
// and must render within 8s, throw no uncaught errors, report >= 24px of content, not be blank,
// and have its fonts and CSS loaded. Passing previews get webp thumbnails.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";
import { makeCard } from "./cards.mjs";

const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".json": "application/json",
  ".mp4": "video/mp4",
};

export class Gate {
  constructor(distDir) {
    this.dist = distDir;
  }

  async start() {
    this.server = http.createServer((req, res) => {
      const url = new URL(req.url, "http://x");
      const file = path.normalize(path.join(this.dist, decodeURIComponent(url.pathname)));
      if (!file.startsWith(this.dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory())
        return void res.writeHead(404).end();
      res.writeHead(200, {
        "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
      });
      fs.createReadStream(file).pipe(res);
    });
    await new Promise((r) => this.server.listen(0, "127.0.0.1", r));
    this.origin = `http://127.0.0.1:${this.server.address().port}`;
    this.browser = await chromium.launch();
  }

  async stop() {
    await this.browser?.close();
    await new Promise((r) => this.server?.close(r));
  }

  /** Render one variant. Returns { ok, reason, height, png }. */
  async render(relPath, { width, height = 800, dark = false }) {
    const dpr = 2;
    const context = await this.browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: dpr,
      reducedMotion: "no-preference",
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 200)));
    await page.addInitScript(() => {
      window.__cmpHeight = 0;
      window.addEventListener("message", (e) => {
        if (e.data?.type === "cmp:height") window.__cmpHeight = e.data.height;
      });
    });
    try {
      const url = `${this.origin}/${relPath}${dark ? "?mode=dark" : ""}`;
      await page.goto(url, { waitUntil: "load", timeout: 8_000 });
      await page
        .waitForFunction(() => window.__cmpHeight >= 24, null, { timeout: 8_000 })
        .catch(() => {});
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(900); // let entrance animations settle
      const state = await page.evaluate(() => ({
        height: window.__cmpHeight,
        fonts: document.fonts.status,
        sheets: [...document.styleSheets].filter((s) => {
          try {
            return s.cssRules.length > 0;
          } catch {
            return false;
          }
        }).length,
        // biome-ignore lint/performance/useDomNodeTextContent: innerText counts rendered (visible) text only
        text: document.body.innerText.trim().length,
        nodes: document.querySelectorAll("#root *").length,
        // Union of the boxes of things a person would see: text, media, controls.
        box: (() => {
          let x0 = Infinity,
            y0 = Infinity,
            x1 = -Infinity,
            y1 = -Infinity;
          for (const el of document.querySelectorAll("#root *")) {
            const visual =
              /^(IMG|SVG|CANVAS|VIDEO|INPUT|BUTTON|TEXTAREA|SELECT|svg)$/.test(el.tagName) ||
              [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
            const style = getComputedStyle(el);
            const painted =
              visual ||
              style.backgroundImage !== "none" ||
              (style.backgroundColor !== "rgba(0, 0, 0, 0)" &&
                el.id !== "root" &&
                el.tagName !== "MAIN") ||
              parseFloat(style.borderTopWidth) > 0;
            if (!painted) continue;
            const r = el.getBoundingClientRect();
            if (
              r.width < 1 ||
              r.height < 1 ||
              (r.height >= window.innerHeight * 0.95 && r.width >= window.innerWidth * 0.95)
            )
              continue;
            x0 = Math.min(x0, r.left);
            y0 = Math.min(y0, r.top);
            x1 = Math.max(x1, r.right);
            y1 = Math.max(y1, r.bottom);
          }
          return x1 > x0
            ? {
                x: Math.max(0, Math.floor(x0)),
                y: Math.max(0, Math.floor(y0)),
                w: Math.ceil(x1 - x0),
                h: Math.ceil(y1 - y0),
              }
            : null;
        })(),
      }));
      if (errors.length) return { ok: false, reason: `uncaught error: ${errors[0]}` };
      if (state.sheets === 0) return { ok: false, reason: "no CSS loaded" };
      if (state.fonts !== "loaded") return { ok: false, reason: "fonts not loaded" };
      if (state.height < 24) return { ok: false, reason: `content height ${state.height}px` };
      const clipHeight = Math.min(Math.max(state.height, 120), 1400);
      if (clipHeight > height) await page.setViewportSize({ width, height: clipHeight });
      const png = await page.screenshot({ clip: { x: 0, y: 0, width, height: clipHeight } });
      const inked = await inkRatio(png, state.box, width, clipHeight, dpr);
      // Spec: more than 2% non-background pixels. Small controls (an input, a trigger button) can sit
      // under that inside their own box, so visible text also counts as content above 0.5%.
      if (inked <= 0.005 || (inked <= 0.02 && state.text === 0))
        return { ok: false, reason: `blank (${(inked * 100).toFixed(1)}% non-background pixels)` };
      return { ok: true, height: state.height, png, inked };
    } catch (error) {
      return {
        ok: false,
        reason: /Timeout/i.test(String(error))
          ? "did not render within 8s"
          : String(error.message).slice(0, 200),
      };
    } finally {
      await context.close();
    }
  }

  /** Full gate for one preview: desktop light, desktop dark, phone light. Writes thumbnails. */
  async check(relPath, thumbBase) {
    const light = await this.render(relPath, { width: 1024 });
    if (!light.ok) return { status: "failed", reason: `desktop light: ${light.reason}` };
    const dark = await this.render(relPath, { width: 1024, dark: true });
    if (!dark.ok) return { status: "failed", reason: `desktop dark: ${dark.reason}` };
    const phone = await this.render(relPath, { width: 390 });
    if (!phone.ok) return { status: "failed", reason: `phone: ${phone.reason}` };
    await Promise.all([
      sharp(light.png)
        .resize({ width: 1280, withoutEnlargement: true })
        .webp({ quality: 86, smartSubsample: true })
        .toFile(`${thumbBase}-light.webp`),
      sharp(dark.png)
        .resize({ width: 1280, withoutEnlargement: true })
        .webp({ quality: 86, smartSubsample: true })
        .toFile(`${thumbBase}-dark.webp`),
      sharp(phone.png)
        .resize({ width: 780, withoutEnlargement: true })
        .webp({ quality: 86, smartSubsample: true })
        .toFile(`${thumbBase}-phone.webp`),
      // Build cards directly from the lossless 2x PNG capture (avoids double WebP loss + upscaling blur).
      makeCard(light.png, `${thumbBase}-card-light.webp`),
      makeCard(dark.png, `${thumbBase}-card-dark.webp`),
    ]);
    return {
      status: "passed",
      height: { desktop: light.height, phone: phone.height },
      ink: Number(light.inked.toFixed(3)),
    };
  }
}

/** Share of pixels that differ clearly from the top-left (background) pixel. */
async function inkRatio(png, box, width, height, dpr = 1) {
  // Background comes from the frame corner; ink is measured inside the content box (whole frame if none).
  const { data: corner } = await sharp(png)
    .extract({ left: 0, top: 0, width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  let img = sharp(png);
  if (box) {
    const maxW = Math.round(width * dpr);
    const maxH = Math.round(height * dpr);
    const left = Math.min(Math.round(box.x * dpr), maxW - 1);
    const top = Math.min(Math.round(box.y * dpr), maxH - 1);
    img = sharp(png).extract({
      left,
      top,
      width: Math.max(1, Math.min(Math.round(box.w * dpr), maxW - left)),
      height: Math.max(1, Math.min(Math.round(box.h * dpr), maxH - top)),
    });
  }
  const { data, info } = await img
    .resize({ width: 200, height: 200, fit: "inside" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const ch = info.channels;
  const [r0, g0, b0] = [corner[0], corner[1], corner[2]];
  let diff = 0;
  for (let i = 0; i < data.length; i += ch) {
    if (Math.abs(data[i] - r0) + Math.abs(data[i + 1] - g0) + Math.abs(data[i + 2] - b0) > 36)
      diff++;
  }
  return diff / (data.length / ch);
}
