// Image features for matching a cropped part against preview thumbnails, using sharp only (no
// model downloads, no paid APIs, deterministic in CI).
//
// What "looks alike" means here, measured on real crops (see match.test.ts and the PR notes):
// - theme: overall lightness and contrast (a dark dense table should meet dark dense tables),
// - colour: a coarse hue/lightness histogram plus how colourful the accent is,
// - density: edge strength and how much of the area carries detail (busy vs airy),
// - structure: a small grayscale layout grid of the content after trimming empty margins, and
// - shape: the content's aspect ratio.
// Each feature becomes a similarity in 0–1; the score is their weighted mean.
import { boxToPixels, type PartBox } from "@cc/core/sites";
import sharp, { type Sharp } from "sharp";

export const GRID = 12;
const HIST_HUES = 12;
const WORK = 160;

export interface ImageFeatures {
  /** Mean lightness 0–1 and its standard deviation. */
  lightness: number;
  contrast: number;
  /** Mean colourfulness (Hasler–Süsstrunk, scaled to ~0–1). */
  colourfulness: number;
  /** Hue histogram over saturated pixels (12 bins) + 3 lightness bins for neutral pixels. */
  histogram: number[];
  /** Mean Sobel magnitude (0–1) and the share of pixels with a visible edge. */
  edges: number;
  detail: number;
  /** Width / height of the trimmed content. */
  aspect: number;
  /** GRID×GRID mean lightness of the trimmed content, normalised to zero mean. */
  layout: number[];
}

interface Raw {
  data: Buffer;
  width: number;
  height: number;
}

async function rgb(input: Sharp): Promise<Raw> {
  const { data, info } = await input
    .removeAlpha()
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** Cut empty margins (anything close to the corner colour) so padding does not count as design. */
async function trimmed(image: Sharp): Promise<Sharp> {
  const buffer = await image.png().toBuffer();
  try {
    const { data, info } = await sharp(buffer).trim({ threshold: 18 }).png().toBuffer({
      resolveWithObject: true,
    });
    // A trim that leaves a sliver means the image was one flat colour; keep it whole.
    if (info.width < 8 || info.height < 8) return sharp(buffer);
    return sharp(data);
  } catch {
    return sharp(buffer);
  }
}

function lum(r: number, g: number, b: number): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function hueBin(r: number, g: number, b: number): number | null {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta < 40 || max < 40) return null;
  let h: number;
  if (max === r) h = ((g - b) / delta) % 6;
  else if (max === g) h = (b - r) / delta + 2;
  else h = (r - g) / delta + 4;
  const deg = (h * 60 + 360) % 360;
  return Math.floor(deg / (360 / HIST_HUES)) % HIST_HUES;
}

export async function featuresOf(input: Sharp): Promise<ImageFeatures> {
  const content = await trimmed(input);
  const meta = await content.metadata();
  const aspect = (meta.width ?? 1) / Math.max(1, meta.height ?? 1);
  const work = await rgb(content.clone().resize(WORK, WORK, { fit: "inside" }));
  const { data, width, height } = work;
  const n = width * height;
  const lums = new Float64Array(n);
  const hist = new Array<number>(HIST_HUES + 3).fill(0);
  let sumL = 0;
  let sumRg = 0;
  let sumYb = 0;
  let sumRg2 = 0;
  let sumYb2 = 0;
  for (let i = 0; i < n; i++) {
    const r = data[i * 3] ?? 0;
    const g = data[i * 3 + 1] ?? 0;
    const b = data[i * 3 + 2] ?? 0;
    const l = lum(r, g, b);
    lums[i] = l;
    sumL += l;
    const rg = r - g;
    const yb = 0.5 * (r + g) - b;
    sumRg += rg;
    sumYb += yb;
    sumRg2 += rg * rg;
    sumYb2 += yb * yb;
    const bin = hueBin(r, g, b);
    const slot = bin ?? HIST_HUES + Math.min(2, Math.floor(l * 3));
    hist[slot] = (hist[slot] ?? 0) + 1;
  }
  const lightness = sumL / n;
  let varL = 0;
  for (let i = 0; i < n; i++) varL += ((lums[i] ?? 0) - lightness) ** 2;
  const contrast = Math.sqrt(varL / n);
  const mRg = sumRg / n;
  const mYb = sumYb / n;
  const sd = Math.sqrt(Math.max(0, sumRg2 / n - mRg ** 2) + Math.max(0, sumYb2 / n - mYb ** 2));
  const colourfulness = Math.min(1, (sd + 0.3 * Math.hypot(mRg, mYb)) / 120);

  let edgeSum = 0;
  let edgeCount = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const at = (dx: number, dy: number) => lums[(y + dy) * width + (x + dx)] ?? 0;
      const gx = at(1, -1) + 2 * at(1, 0) + at(1, 1) - at(-1, -1) - 2 * at(-1, 0) - at(-1, 1);
      const gy = at(-1, 1) + 2 * at(0, 1) + at(1, 1) - at(-1, -1) - 2 * at(0, -1) - at(1, -1);
      const mag = Math.min(1, Math.hypot(gx, gy) / 4);
      edgeSum += mag;
      if (mag > 0.08) edgeCount++;
    }
  }
  const inner = Math.max(1, (width - 2) * (height - 2));

  const grid = await rgb(content.clone().resize(GRID, GRID, { fit: "fill" }));
  const layout: number[] = [];
  for (let i = 0; i < GRID * GRID; i++) {
    layout.push(lum(grid.data[i * 3] ?? 0, grid.data[i * 3 + 1] ?? 0, grid.data[i * 3 + 2] ?? 0));
  }
  const mean = layout.reduce((a, b) => a + b, 0) / layout.length;
  const total = hist.reduce((a, b) => a + b, 0) || 1;
  return {
    lightness,
    contrast,
    colourfulness,
    histogram: hist.map((v) => v / total),
    edges: edgeSum / inner,
    detail: edgeCount / inner,
    aspect,
    layout: layout.map((v) => v - mean),
  };
}

export async function featuresOfFile(file: string | Buffer): Promise<ImageFeatures> {
  return featuresOf(sharp(file));
}

/** Features of one part's crop out of a full screenshot. */
export async function featuresOfCrop(file: string | Buffer, box: PartBox): Promise<ImageFeatures> {
  const meta = await sharp(file).metadata();
  const rect = boxToPixels(box, meta.width ?? 1, meta.height ?? 1);
  return featuresOf(sharp(file).extract(rect));
}

export async function cropToBuffer(file: string | Buffer, box: PartBox): Promise<Buffer> {
  const meta = await sharp(file).metadata();
  const rect = boxToPixels(box, meta.width ?? 1, meta.height ?? 1);
  return sharp(file).extract(rect).png().toBuffer();
}

// ---------------------------------------------------------------------------------------------
// Similarity

const close = (a: number, b: number, scale: number) => Math.exp(-Math.abs(a - b) / scale);

function histogramIntersection(a: readonly number[], b: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.min(a[i] ?? 0, b[i] ?? 0);
  return s;
}

function cosine(a: readonly number[], b: readonly number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += (a[i] ?? 0) * (b[i] ?? 0);
    na += (a[i] ?? 0) ** 2;
    nb += (b[i] ?? 0) ** 2;
  }
  if (na < 1e-9 || nb < 1e-9) return 0.5;
  return (dot / Math.sqrt(na * nb) + 1) / 2;
}

export interface Weights {
  theme: number;
  colour: number;
  density: number;
  layout: number;
  shape: number;
}

/**
 * Chosen with `src/evaluate.ts` against eval/judgments.json (blind human picks): overlap@3 of
 * 1.86 out of 3, against 1.12 for random order and 0.86 for catalog order. Shape and layout
 * matter most because they separate an open menu from a closed trigger and underline tabs from
 * pill tabs; theme and colour break ties.
 */
export const DEFAULT_WEIGHTS: Weights = {
  theme: 0.15,
  colour: 0.15,
  density: 0.15,
  layout: 0.25,
  shape: 0.3,
};

export function similarity(
  a: ImageFeatures,
  b: ImageFeatures,
  weights: Weights = DEFAULT_WEIGHTS,
): number {
  const theme =
    0.7 * close(a.lightness, b.lightness, 0.18) + 0.3 * close(a.contrast, b.contrast, 0.1);
  const colour =
    0.6 * histogramIntersection(a.histogram, b.histogram) +
    0.4 * close(a.colourfulness, b.colourfulness, 0.15);
  const density = 0.5 * close(a.edges, b.edges, 0.05) + 0.5 * close(a.detail, b.detail, 0.12);
  const layout = cosine(a.layout, b.layout);
  const shape = close(Math.log(a.aspect), Math.log(b.aspect), 0.9);
  const total = weights.theme + weights.colour + weights.density + weights.layout + weights.shape;
  return (
    (weights.theme * theme +
      weights.colour * colour +
      weights.density * density +
      weights.layout * layout +
      weights.shape * shape) /
    total
  );
}
