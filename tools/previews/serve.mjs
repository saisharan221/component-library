// Static server for preview bundles on their own origin (PREVIEW_ORIGIN from @cc/config).
// CORS is open to the site origin (SITE_URL) only; hashed assets get immutable caching.
// Run with Bun (`bun run serve`) so the TypeScript workspace imports resolve.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getPublicConfig } from "@cc/config";
import { cacheControlFor, contentTypeFor } from "./src/assets.ts";

const { PREVIEW_ORIGIN, SITE_URL } = getPublicConfig();
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "dist");
const port = Number(process.env.PORT || new URL(PREVIEW_ORIGIN).port || 4401);
const siteOrigin = new URL(SITE_URL).origin;
// The site origin, plus its loopback alias in local dev (localhost ↔ 127.0.0.1).
const loopback = (o) => o.replace("://localhost", "://127.0.0.1");
const allowedOrigin = (origin) =>
  origin && loopback(origin) === loopback(siteOrigin) ? origin : siteOrigin;

http
  .createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    let file = path.normalize(path.join(root, decodeURIComponent(url.pathname)));
    if (file !== root && !file.startsWith(root + path.sep)) return void res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory())
      file = path.join(file, "index.html");
    if (!fs.existsSync(file)) return void res.writeHead(404).end("not found");
    const contentType = contentTypeFor(file);
    res.writeHead(200, {
      "content-type": contentType,
      // Same form policy as the production Worker: demos can't submit anywhere.
      ...(contentType.startsWith("text/html")
        ? { "content-security-policy": "form-action 'none'" }
        : {}),
      "access-control-allow-origin": allowedOrigin(req.headers.origin),
      vary: "origin",
      "cache-control": cacheControlFor(path.relative(root, file)),
      "x-content-type-options": "nosniff",
    });
    fs.createReadStream(file).pipe(res);
  })
  .listen(port, () => console.log(`previews on ${PREVIEW_ORIGIN} (serving ${root})`));
