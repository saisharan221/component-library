// Open Graph images rendered at build time: satori lays out the card (text becomes paths, so the
// font is exact), sharp turns the SVG into PNG. Thumbnails come from the local preview build.
import fs from "node:fs";
import path from "node:path";
import satori from "satori";
import sharp from "sharp";
import { OG } from "@/styles/tokens";
import { SITE_NAME } from "../../../../site.config.ts";

const W = 1200;
const H = 630;

function root() {
  let dir = process.cwd();
  while (!fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) dir = path.dirname(dir);
  return dir;
}
const fontDir = path.join(root(), "apps/site/node_modules/@fontsource/manrope/files");
const fonts = [500, 600, 700].map((weight) => ({ name: "Manrope", weight: weight as 500 | 600 | 700, style: "normal" as const, data: fs.readFileSync(path.join(fontDir, `manrope-latin-${weight}-normal.woff`)) }));

/** A preview-origin relative path (e.g. "magicui/thumbs/x-card-dark.webp") as a PNG data URI. */
export async function thumbData(rel: string): Promise<string | null> {
  const file = path.join(root(), "apps/previews/dist", rel);
  if (!fs.existsSync(file)) return null;
  const png = await sharp(file).resize(400, 250, { fit: "cover" }).png().toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

type Node = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, ...children: (Node | string | null | false)[]): Node => ({
  type,
  props: { style, children: children.filter((c) => c !== null && c !== false) },
});

export interface OgCard {
  eyebrow: string;
  title: string;
  sub?: string;
  thumbs?: string[]; // data URIs
}

export async function renderOg({ eyebrow, title, sub, thumbs = [] }: OgCard): Promise<Buffer> {
  // The mark: two components side by side, one picked (cobalt). Mirrors components/Mark.astro.
  const mark = h(
    "div",
    { display: "flex", position: "relative", width: 34, height: 34 },
    h("div", { position: "absolute", left: 3, top: 4, width: 13, height: 26, borderRadius: 7, backgroundColor: OG.fg }),
    h("div", { position: "absolute", left: 18, top: 4, width: 13, height: 26, borderRadius: 7, backgroundColor: OG.accent }),
  );
  const img = (src: string): Node => ({ type: "img", props: { src, width: 228, height: 142, style: { width: 228, height: 142, borderRadius: 18, objectFit: "cover" } } });
  const rows = [thumbs.slice(0, 2), thumbs.slice(2, 4)].filter((r) => r.length);
  const mosaic = thumbs.length
    ? h("div", { display: "flex", flexDirection: "column", gap: 14, flexShrink: 0 }, ...rows.map((r) => h("div", { display: "flex", gap: 14 }, ...r.map(img))))
    : null;

  const tree = h(
    "div",
    {
      // satori sizes the content box: subtract the padding so the card is exactly W×H.
      width: W - 128,
      height: H - 128,
      display: "flex",
      flexDirection: "column",
      padding: 64,
      backgroundColor: OG.bg,
      // The site's horizon light, rising from the bottom centre; the rest stays near-black.
      backgroundImage: `radial-gradient(60% 55% at 50% 100%, ${OG.ice}38 0%, ${OG.accent}55 30%, ${OG.indigo}26 58%, ${OG.bg}00 85%)`,
      color: OG.fg,
      fontFamily: "Manrope",
    },
    h(
      "div",
      { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 40 },
      h(
        "div",
        { display: "flex", flexDirection: "column", flex: 1, minWidth: 0 },
        h("div", { fontSize: 22, fontWeight: 500, color: OG.accentInk }, eyebrow),
        h("div", { fontSize: title.length > 34 ? 58 : 72, fontWeight: 600, lineHeight: 1.02, letterSpacing: -1.6, marginTop: 18 }, title),
        sub ? h("div", { fontSize: 28, fontWeight: 500, color: OG.muted, marginTop: 22, lineHeight: 1.3 }, sub) : null,
      ),
      mosaic,
    ),
    h("div", { display: "flex", alignItems: "center", gap: 14, marginTop: "auto" }, mark, h("div", { fontSize: 26, fontWeight: 600, letterSpacing: -0.2 }, SITE_NAME)),
  );
  const svg = await satori(tree as unknown as React.ReactNode, { width: W, height: H, fonts });
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}
