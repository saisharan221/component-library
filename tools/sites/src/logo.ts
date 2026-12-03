/**
 * Fetch each product's own official icon (apple-touch-icon, icon links, or the standard favicon
 * paths on the product's site) and store it next to the site's content as `logo.png`.
 *
 *   bun run src/logo.ts --only grafana,plausible
 *
 * Identification only: the icon is kept as the product ships it (resized down to 128px, never
 * recoloured, cropped or redrawn). robots.txt is checked for every URL, one request at a time.
 * The source URL is recorded in site.json (`logo.source`) so it can be audited.
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { AGENT_TOKEN } from "./capture.ts";
import { loadSites, saveSite, siteDir } from "./content.ts";
import { onlyList } from "./paths.ts";
import { allowedForCapture, parseRobots, type RobotsGroup } from "./robots.ts";

export const LOGO_SIZE = 128;
const UA = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 ${AGENT_TOKEN}/1.0 (+https://kesai.dev/sites)`;

/** Icon URLs a page declares, best first: apple-touch-icon, then sized icons (largest first). */
export function iconLinks(html: string, base: string): string[] {
  const links: { href: string; score: number }[] = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const rel = /\brel=["']?([^"'>]+)["']?/i.exec(tag)?.[1]?.toLowerCase() ?? "";
    if (!/(^|\s)(apple-touch-icon|icon|shortcut icon)(\s|$)/.test(rel)) continue;
    const href = /\bhref=["']?([^"'\s>]+)["']?/i.exec(tag)?.[1];
    if (!href) continue;
    const size = Number(/\bsizes=["']?(\d+)x\d+/i.exec(tag)?.[1] ?? 0);
    const svg = /\.svg(\?|$)/i.test(href) || /image\/svg/i.test(tag);
    const score = (rel.includes("apple-touch-icon") ? 1000 : 0) + (svg ? 600 : 0) + size;
    try {
      links.push({ href: new URL(href, base).toString(), score });
    } catch {
      // Ignore malformed hrefs.
    }
  }
  return [...new Map(links.sort((a, b) => b.score - a.score).map((l) => [l.href, l])).keys()];
}

/** The largest image inside a .ico file (modern icons embed PNGs; BMP entries are skipped). */
export function pngFromIco(data: Buffer): Buffer | null {
  if (data.length < 6 || data.readUInt16LE(0) !== 0 || data.readUInt16LE(2) !== 1) return null;
  const count = data.readUInt16LE(4);
  let best: { size: number; buf: Buffer } | null = null;
  for (let i = 0; i < count; i++) {
    const at = 6 + i * 16;
    if (at + 16 > data.length) break;
    const w = data[at] || 256;
    const length = data.readUInt32LE(at + 8);
    const offset = data.readUInt32LE(at + 12);
    const buf = data.subarray(offset, offset + length);
    const isPng = buf.length > 8 && buf.readUInt32BE(0) === 0x89504e47;
    if (isPng && (!best || w > best.size)) best = { size: w, buf };
  }
  return best?.buf ?? null;
}

/** Decode any icon we can into a square-fitted PNG, keeping its own colours and transparency. */
export async function normaliseIcon(data: Buffer): Promise<{ png: Buffer; size: number } | null> {
  const input = pngFromIco(data) ?? data;
  try {
    const meta = await sharp(input, { density: 384 }).metadata();
    const size = Math.max(meta.width ?? 0, meta.height ?? 0);
    if (size < 16) return null;
    const png = await sharp(input, { density: 384 })
      .resize(LOGO_SIZE, LOGO_SIZE, {
        fit: "contain",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
        withoutEnlargement: false,
      })
      .png({ compressionLevel: 9 })
      .toBuffer();
    return { png, size };
  } catch {
    return null;
  }
}

const robots = new Map<string, RobotsGroup[]>();
async function allowed(url: string): Promise<boolean> {
  const { origin } = new URL(url);
  if (!robots.has(origin)) {
    const res = await fetch(`${origin}/robots.txt`, { headers: { "user-agent": UA } }).catch(
      () => null,
    );
    const text = res?.ok ? await res.text() : "";
    robots.set(origin, /^\s*</.test(text) ? [] : parseRobots(text));
  }
  return allowedForCapture(robots.get(origin) ?? [], AGENT_TOKEN, url);
}

async function get(url: string): Promise<Response | null> {
  if (!(await allowed(url))) return null;
  await new Promise((r) => setTimeout(r, 1200));
  return fetch(url, { headers: { "user-agent": UA }, redirect: "follow" }).catch(() => null);
}

async function fetchLogo(pageUrl: string) {
  const page = await get(pageUrl);
  const html = page?.ok ? await page.text() : "";
  const origin = new URL(page?.url || pageUrl).origin;
  const candidates = [
    ...iconLinks(html, page?.url || pageUrl),
    `${origin}/apple-touch-icon.png`,
    `${origin}/favicon.ico`,
  ];
  let best: { png: Buffer; size: number; source: string } | null = null;
  for (const url of [...new Set(candidates)]) {
    const res = await get(url);
    if (!res?.ok) continue;
    const icon = await normaliseIcon(Buffer.from(await res.arrayBuffer()));
    if (icon && (!best || icon.size > best.size)) best = { ...icon, source: url };
    if (best && best.size >= 128) break;
  }
  return best;
}

async function main() {
  for (const site of loadSites(undefined, onlyList(process.argv))) {
    const from = site.logo?.from ?? site.url;
    const logo = await fetchLogo(from);
    if (!logo) {
      console.warn(`[logo] ${site.slug}: no usable icon at ${from}; the page shows an initial`);
      continue;
    }
    fs.writeFileSync(path.join(siteDir(site.slug), "logo.png"), logo.png);
    saveSite({ ...site, logo: { ...site.logo, source: logo.source } });
    console.log(`[logo] ${site.slug}: ${logo.size}px from ${logo.source}`);
  }
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
