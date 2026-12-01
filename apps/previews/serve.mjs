// Static server for preview bundles on their own origin (port from site.config.ts).
// CORS is open to the site origin only; hashed assets get immutable caching.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { PREVIEW_ORIGIN, SITE_URL } from "../../site.config.ts";

const root = path.join(path.dirname(new URL(import.meta.url).pathname), "dist");
const port = Number(new URL(PREVIEW_ORIGIN).port || 4401);
const siteOrigin = new URL(SITE_URL).origin;
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
};
// The site origin, plus its loopback alias in local dev (localhost ↔ 127.0.0.1).
const loopback = (o) => o.replace("://localhost", "://127.0.0.1");
const allowedOrigin = (origin) => (origin && loopback(origin) === loopback(siteOrigin) ? origin : siteOrigin);
const HASHED = /[.-][A-Za-z0-9_-]{8,}\.(js|css|woff2?|ttf|svg|png|webp)$/;

http
  .createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    let file = path.normalize(path.join(root, decodeURIComponent(url.pathname)));
    if (!file.startsWith(root)) return void res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!fs.existsSync(file)) return void res.writeHead(404).end("not found");
    const headers = {
      "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
      "access-control-allow-origin": allowedOrigin(req.headers.origin),
      vary: "origin",
      "cache-control": HASHED.test(file) ? "public, max-age=31536000, immutable" : "public, max-age=60",
      "x-content-type-options": "nosniff",
    };
    res.writeHead(200, headers);
    fs.createReadStream(file).pipe(res);
  })
  .listen(port, () => console.log(`previews on ${PREVIEW_ORIGIN}`));
