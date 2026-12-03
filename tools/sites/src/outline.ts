/**
 * Review helper: draw every part's box and label on its screenshot, written to
 * `.cache/outline/<site>--<screen>.<variant>.png`, to check boxes by eye before approving.
 *
 *   bun run src/outline.ts --only grafana [--variant dark]
 */
import fs from "node:fs";
import path from "node:path";
import { boxToPixels, type ScreenVariant } from "@cc/core/sites";
import sharp from "sharp";
import { imageFile, loadSites } from "./content.ts";
import { CACHE_DIR, flagValue, onlyList } from "./paths.ts";

const COLOURS: Record<string, string> = {
  approved: "#16a34a",
  draft: "#f59e0b",
  hidden: "#dc2626",
};
const xml = (s: string) => s.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);

const argv = process.argv.slice(2);
const variant = (flagValue(argv, "variant") ?? "light") as ScreenVariant;
for (const site of loadSites(undefined, onlyList(argv))) {
  for (const screen of site.screens) {
    const file = imageFile(site.slug, screen.slug, variant);
    if (!fs.existsSync(file)) continue;
    const width = 1440;
    const meta = await sharp(file).metadata();
    const height = Math.round(((meta.height ?? 900) / (meta.width ?? 1440)) * width);
    const rects = screen.parts
      .flatMap((part) => {
        const box = variant === "phone" ? part.boxPhone : part.box;
        if (!box) return [];
        const r = boxToPixels(box, width, height);
        const c = COLOURS[part.status] ?? "#3b82f6";
        return [
          `<rect x="${r.left}" y="${r.top}" width="${r.width}" height="${r.height}" fill="none" stroke="${c}" stroke-width="3"/>`,
          `<rect x="${r.left}" y="${Math.max(0, r.top - 20)}" width="${part.slug.length * 8 + 60}" height="20" fill="${c}"/>`,
          `<text x="${r.left + 4}" y="${Math.max(14, r.top - 6)}" font-size="13" font-family="sans-serif" fill="#fff">${xml(part.slug)} · ${part.type}</text>`,
        ];
      })
      .join("");
    const out = path.join(CACHE_DIR, "outline", `${site.slug}--${screen.slug}.${variant}.png`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await sharp(file)
      .resize(width, height)
      .composite([
        { input: Buffer.from(`<svg width="${width}" height="${height}">${rects}</svg>`) },
      ])
      .png()
      .toFile(out);
    console.log(out);
  }
}
