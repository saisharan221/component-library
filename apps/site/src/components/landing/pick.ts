// Build-time picks for the landing page: which real previews to show where. Only previews whose
// card image exists on disk, with a light stage and real content, so no tile is ever blank or black.
import fs from "node:fs";
import path from "node:path";
import { compareSet, preview, type Preview } from "@/lib/catalog";

function findRoot(start = process.cwd()): string {
  let dir = start;
  while (!fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) {
    const up = path.dirname(dir);
    if (up === dir) return start;
    dir = up;
  }
  return dir;
}
const DIST = path.join(findRoot(), "apps/previews/dist");
const exists = new Map<string, boolean>();
export const fileExists = (rel: string) => {
  if (!exists.has(rel)) exists.set(rel, fs.existsSync(path.join(DIST, rel)));
  return exists.get(rel)!;
};

/** Icon packs and logo sets file their glyphs under many types; as a picture of "a dialog" they mislead. */
const GLYPH_LIBS = new Set(["coolicons", "vadivam", "iconaut", "logoforge", "heroicons-animated", "hugeicons-animated", "animate-ui", "000h-cojeev"]);
const lightness = (hex?: string) => {
  const m = hex?.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return 1;
  const [r, g, b] = m.slice(1).map((h) => parseInt(h, 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const showable = (p: Preview) =>
  !GLYPH_LIBS.has(p.lib) && fileExists(p.cards.light) && lightness(p.tone?.light) > 0.85 && p.height.desktop >= 96 && p.height.desktop <= 900;

/** Up to n showable previews from a compare set, richest content first among the set's first ten.
 *  minHeight drops closed triggers (a lone "Open dialog" button), which blur when shown as a tile. */
export function setPicks(type: string, n: number, minHeight = 0): Preview[] {
  const ids = compareSet(type)?.entries ?? [];
  const list = ids.map((id) => preview(id)).filter((p): p is Preview => Boolean(p) && showable(p!) && p!.height.desktop >= minHeight);
  const head = list.slice(0, 10).sort((a, b) => b.height.desktop - a.height.desktop);
  return [...head, ...list.slice(10)].slice(0, n);
}

/** File names a preview adds (from its bundled source), for the "what an agent creates" list. */
export function sourceFileNames(p: Preview): string[] {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(DIST, p.sourceFile), "utf8")) as { files?: { path: string }[] };
    return (raw.files ?? []).map((f) => path.basename(f.path));
  } catch {
    return [];
  }
}

/** Pixel size of a WebP on the preview origin (read from its header), so frames match the shot. */
export function imageSize(rel: string): { w: number; h: number } | null {
  try {
    const d = fs.readFileSync(path.join(DIST, rel)).subarray(0, 30);
    const kind = d.toString("ascii", 12, 16);
    if (kind === "VP8X") return { w: d.readUIntLE(24, 3) + 1, h: d.readUIntLE(27, 3) + 1 };
    if (kind === "VP8 ") return { w: d.readUInt16LE(26) & 0x3fff, h: d.readUInt16LE(28) & 0x3fff };
    if (kind === "VP8L") {
      const b = d.readUInt32LE(21);
      return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 };
    }
  } catch {}
  return null;
}

