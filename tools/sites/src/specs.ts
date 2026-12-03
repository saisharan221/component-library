// Measured specs for a screen: type sizes, spacing rhythm, radii, accent colours and control
// height, read from computed styles at capture time (visible elements in the viewport only), so a
// reference comes with numbers an agent can start from instead of adjectives.
//
// `collectStyleSamples` runs in the page (no imports, no closures); everything else is pure and
// unit-tested. `screenshotAccents` is the fallback when a page can't be measured again.
import type { ScreenSpecs } from "@cc/core/sites";
import sharp from "sharp";

/** Raw samples from one page, as returned by `collectStyleSamples`. */
export interface StyleSamples {
  /** [font-size px, characters, first font family] per element with its own text. */
  text: [number, number, string][];
  /** Padding and gap values (px) of each element, deduplicated per element. */
  spacing: number[];
  /** [radius px, shorter side px] per rounded element. */
  radius: [number, number][];
  /** [css colour, weight, role] for text colour, fills and borders of interface elements. */
  colors: [string, number, "text" | "fill" | "border"][];
  /** Background of the page itself (html or body, first one that is painted). */
  page: string | null;
  /** Heights (px) of buttons, inputs, selects and tabs (20–80px; icon toggles excluded). */
  controls: number[];
}

/**
 * Runs in the page. Reads computed styles of visible, on-screen elements; skips anything inside
 * SVG, canvas, images and video (charts and pictures are content, not the interface's style).
 */
export function collectStyleSamples(): StyleSamples {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const painted = (c: string) => c && c !== "transparent" && !/rgba\([^)]*,\s*0\)$/.test(c);
  const htmlBg = getComputedStyle(document.documentElement).backgroundColor;
  const bodyBg = getComputedStyle(document.body).backgroundColor;
  const out: StyleSamples = {
    text: [],
    spacing: [],
    radius: [],
    colors: [],
    controls: [],
    page: painted(bodyBg) ? bodyBg : painted(htmlBg) ? htmlBg : null,
  };
  const num = (v: string) => {
    const n = Number.parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  };
  const controlSelector =
    'button, select, [role="button"], [role="tab"], input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="range"])';
  for (const el of Array.from(document.body.querySelectorAll<HTMLElement>("*"))) {
    if (el.closest("svg, canvas, img, video, picture, iframe, object")) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (r.bottom <= 0 || r.right <= 0 || r.top >= vh || r.left >= vw) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility !== "visible" || cs.display === "none" || num(cs.opacity) < 0.05) continue;
    const area = Math.min(r.width, vw) * Math.min(r.height, vh);

    let chars = 0;
    for (const node of Array.from(el.childNodes)) {
      if (node.nodeType === 3) chars += (node.textContent ?? "").trim().length;
    }
    if (chars > 0) {
      const family = (cs.fontFamily.split(",")[0] ?? "").trim().replace(/^["']|["']$/g, "");
      out.text.push([num(cs.fontSize), chars, family]);
      out.colors.push([cs.color, Math.min(chars, 200), "text"]);
    }

    const sides = new Set<number>();
    for (const v of [
      cs.paddingTop,
      cs.paddingRight,
      cs.paddingBottom,
      cs.paddingLeft,
      cs.rowGap,
      cs.columnGap,
    ]) {
      const n = Math.round(num(v));
      if (n > 0 && n <= 96) sides.add(n);
    }
    out.spacing.push(...sides);

    const radius = num(cs.borderTopLeftRadius);
    if (radius > 0 && !cs.borderTopLeftRadius.includes("%")) {
      out.radius.push([radius, Math.min(r.width, r.height)]);
    }

    if (painted(cs.backgroundColor)) {
      out.colors.push([cs.backgroundColor, area / 400, "fill"]);
    }
    if (num(cs.borderTopWidth) > 0 && cs.borderTopStyle !== "none") {
      out.colors.push([cs.borderTopColor, Math.min(r.width / 20, 40), "border"]);
    }

    if (el.matches(controlSelector) && r.height >= 20 && r.height <= 80) {
      out.controls.push(Math.round(r.height));
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Pure aggregation

const half = (n: number) => Math.round(n * 2) / 2;

/** Values with at least `minShare` of the total weight, most weight first. */
function topByWeight(entries: Iterable<[number, number]>, minShare: number, max: number): number[] {
  const weights = new Map<number, number>();
  let total = 0;
  for (const [value, weight] of entries) {
    weights.set(value, (weights.get(value) ?? 0) + weight);
    total += weight;
  }
  if (!total) return [];
  return [...weights]
    .filter(([, w]) => w / total >= minShare)
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, max)
    .map(([v]) => v);
}

function median(values: readonly number[]): number | undefined {
  if (!values.length) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : half(((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2);
}

const GENERIC_FAMILIES: Record<string, string> = {
  "-apple-system": "system-ui",
  blinkmacsystemfont: "system-ui",
  "system-ui": "system-ui",
  "ui-sans-serif": "system-ui",
  "segoe ui": "system-ui",
  "ui-monospace": "monospace",
};

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

function alphaOf(raw: string | undefined): number {
  if (!raw) return 1;
  return raw.endsWith("%") ? Number.parseFloat(raw) / 100 : Number.parseFloat(raw);
}

const gamma = (v: number) =>
  Math.round(
    255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)),
  );

/** OKLab → sRGB (0–255), clamped. */
export function oklabToRgb(L: number, a: number, b: number): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return {
    r: gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  };
}

/** CIE Lab (D50, as browsers serialise `lab()`/`lch()`) → sRGB (0–255), clamped. */
export function labToRgb(L: number, a: number, b: number): Rgb {
  const fy = (L + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const inv = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (116 * t - 16) / 903.3);
  // D50 white, then Bradford-adapted XYZ (D50) → linear sRGB (D65).
  const x = 0.96422 * inv(fx);
  const y = 1 * (L > 8 ? fy ** 3 : L / 903.3);
  const z = 0.82521 * inv(fz);
  return {
    r: gamma(3.1338561 * x - 1.6168667 * y - 0.4906146 * z),
    g: gamma(-0.9787684 * x + 1.9161415 * y + 0.033454 * z),
    b: gamma(0.0719453 * x - 0.2289914 * y + 1.4052427 * z),
  };
}

/**
 * Computed colours as rgb: `rgb()`/`rgba()`, `#rrggbb`, `oklch()`/`oklab()` (Tailwind 4),
 * `lab()`/`lch()` and `color(srgb …)`. Mostly transparent colours (alpha under 0.5) are ignored.
 */
export function parseColor(css: string): Rgb | null {
  const value = css.trim();
  const ok =
    /^okl(ab|ch)\(\s*([\d.]+%?)\s+([-\d.e]+%?)\s+([-\d.e]+)(?:deg)?(?:\s*\/\s*([\d.]+%?))?\s*\)$/i.exec(
      value,
    );
  if (ok) {
    if (alphaOf(ok[5]) < 0.5) return null;
    const L = ok[2]?.endsWith("%") ? Number.parseFloat(ok[2]) / 100 : Number(ok[2]);
    if (ok[1]?.toLowerCase() === "ab") return oklabToRgb(L, Number(ok[3]), Number(ok[4]));
    const c = Number.parseFloat(ok[3] ?? "0");
    const h = (Number(ok[4]) * Math.PI) / 180;
    return oklabToRgb(L, c * Math.cos(h), c * Math.sin(h));
  }
  const lab =
    /^(lab|lch)\(\s*([\d.]+%?)\s+([-\d.e]+)\s+([-\d.e]+)(?:deg)?(?:\s*\/\s*([\d.]+%?))?\s*\)$/i.exec(
      value,
    );
  if (lab) {
    if (alphaOf(lab[5]) < 0.5) return null;
    const L = Number.parseFloat(lab[2] ?? "0");
    if (lab[1]?.toLowerCase() === "lab") return labToRgb(L, Number(lab[3]), Number(lab[4]));
    const h = (Number(lab[4]) * Math.PI) / 180;
    return labToRgb(L, Number(lab[3]) * Math.cos(h), Number(lab[3]) * Math.sin(h));
  }
  const srgb = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/i.exec(
    value,
  );
  if (srgb) {
    if (alphaOf(srgb[4]) < 0.5) return null;
    const v = (n: string | undefined) => Math.round(Math.min(1, Math.max(0, Number(n))) * 255);
    return { r: v(srgb[1]), g: v(srgb[2]), b: v(srgb[3]) };
  }
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex?.[1]) {
    const n = Number.parseInt(hex[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/i.exec(
    css,
  );
  if (!m) return null;
  if (alphaOf(m[4]) < 0.5) return null;
  return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]) };
}

export function toHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}

/** Hue (0–360) of a clearly coloured value, or null for greys, near-black and near-white. */
export function accentHue({ r, g, b }: Rgb): number | null {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const chroma = max - min;
  const light = (max + min) / 2;
  if (chroma < 0.22 || light < 0.15 || light > 0.9) return null;
  const sat = chroma / (1 - Math.abs(2 * light - 1));
  if (sat < 0.35) return null;
  let h: number;
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  if (max === rr) h = ((gg - bb) / chroma) % 6;
  else if (max === gg) h = (bb - rr) / chroma + 2;
  else h = (rr - gg) / chroma + 4;
  return (h * 60 + 360) % 360;
}

/**
 * Group coloured samples into hue families (30° apart at least) and keep the families that carry
 * a real share of the coloured weight: one blue used for links, buttons and focus counts once.
 */
export function accentFamilies(
  samples: readonly [Rgb, number][],
  minShare = 0.04,
): { hue: number; hex: string; weight: number }[] {
  const coloured = samples.flatMap(([rgb, w]) => {
    const hue = accentHue(rgb);
    return hue === null ? [] : [{ hue, rgb, w }];
  });
  const total = coloured.reduce((n, c) => n + c.w, 0);
  if (!total) return [];
  const families: { hue: number; weight: number; colours: Map<string, number> }[] = [];
  for (const c of [...coloured].sort((a, b) => b.w - a.w)) {
    const family = families.find((f) => {
      const d = Math.abs(f.hue - c.hue);
      return Math.min(d, 360 - d) < 30;
    });
    const hex = toHex(c.rgb);
    if (family) {
      family.weight += c.w;
      family.colours.set(hex, (family.colours.get(hex) ?? 0) + c.w);
    } else {
      families.push({ hue: c.hue, weight: c.w, colours: new Map([[hex, c.w]]) });
    }
  }
  return families
    .filter((f) => f.weight / total >= minShare)
    .sort((a, b) => b.weight - a.weight)
    .map((f) => ({
      hue: Math.round(f.hue),
      weight: f.weight,
      hex: [...f.colours].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "#000000",
    }));
}

/** Relative luminance, 0–1. */
export function luminance({ r, g, b }: Rgb): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** The heaviest neutral colours of one role, as hex, most weight first. */
function neutralsOf(samples: StyleSamples, role: "text" | "fill" | "border"): string[] {
  const weights = new Map<string, number>();
  for (const [css, w, r] of samples.colors) {
    if (r !== role) continue;
    const rgb = parseColor(css);
    if (!rgb || accentHue(rgb) !== null) continue;
    const hex = toHex(rgb);
    weights.set(hex, (weights.get(hex) ?? 0) + w);
  }
  return [...weights].sort((a, b) => b[1] - a[1]).map(([hex]) => hex);
}

/** Key colours as tokens: page, surface, text, muted text, border and the main accent. */
export function paletteOf(
  samples: StyleSamples,
  accent: string | undefined,
): ScreenSpecs["palette"] | undefined {
  const fills = neutralsOf(samples, "fill");
  const pageRgb = samples.page ? parseColor(samples.page) : null;
  // Nothing painted at all means the browser's own canvas: white in a light colour scheme.
  const background = pageRgb ? toHex(pageRgb) : (fills[0] ?? "#ffffff");
  // Body text is the strongest of the heavily used text colours; the next one is the muted step.
  const bg = parseColor(background);
  const texts = neutralsOf(samples, "text");
  // WCAG contrast ratio against the page (1 = invisible, 21 = black on white).
  const contrast = (hex: string) => {
    const a = parseColor(hex);
    if (!a || !bg) return 1;
    const [hi, lo] = [luminance(a), luminance(bg)].sort((x, y) => y - x) as [number, number];
    return (hi + 0.05) / (lo + 0.05);
  };
  // Labels on filled buttons (white on a brand colour) are not the page's text colours.
  const heavy = texts.filter((t) => contrast(t) >= 3).slice(0, 3);
  const text = [...heavy].sort((a, b) => contrast(b) - contrast(a))[0];
  if (!text) return undefined;
  const mutedText = heavy.find((t) => t !== text && contrast(t) < contrast(text) * 0.85);
  const surface = fills.find((f) => f !== background);
  const border = neutralsOf(samples, "border")[0];
  return {
    background,
    ...(surface ? { surface } : {}),
    text,
    ...(mutedText ? { mutedText } : {}),
    ...(border ? { border } : {}),
    ...(accent ? { accent } : {}),
  };
}

/** Turn raw page samples into specs. Every value it sets is marked `dom`. */
export function summarizeSamples(samples: StyleSamples): ScreenSpecs {
  const specs: ScreenSpecs = { method: {} };

  const typeSizes = topByWeight(
    samples.text.map(([size, chars]) => [half(size), chars]),
    0.03,
    6,
  );
  if (typeSizes.length) {
    specs.typeSizes = typeSizes;
    specs.method.typeSizes = "dom";
  }

  const familyWeights = new Map<string, number>();
  let charTotal = 0;
  for (const [, chars, family] of samples.text) {
    const name = GENERIC_FAMILIES[family.toLowerCase()] ?? family;
    if (!name) continue;
    familyWeights.set(name, (familyWeights.get(name) ?? 0) + chars);
    charTotal += chars;
  }
  const families = [...familyWeights]
    .filter(([, w]) => charTotal && w / charTotal >= 0.1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([f]) => f);
  if (families.length) {
    specs.fonts = families;
    specs.method.fonts = "dom";
  }

  if (samples.spacing.length >= 10) {
    const spacing = topByWeight(
      samples.spacing.map((v) => [v, 1]),
      0.04,
      7,
    ).sort((a, b) => a - b);
    if (spacing.length) {
      specs.spacing = spacing;
      specs.method.spacing = "dom";
      const share = (n: number) =>
        samples.spacing.filter((v) => v % n === 0).length / samples.spacing.length;
      const grid = share(8) >= 0.85 ? 8 : share(4) >= 0.85 ? 4 : undefined;
      if (grid) {
        specs.grid = grid;
        specs.method.grid = "dom";
      }
    }
  }

  // Pills and circles (radius at least half the shorter side) say "fully rounded", not a scale.
  const radii = samples.radius
    .filter(([radius, side]) => radius < side / 2 - 0.5)
    .map(([radius]) => [half(radius), 1] as [number, number]);
  if (radii.length >= 3) {
    const radius = topByWeight(radii, 0.08, 3);
    if (radius.length) {
      specs.radius = radius;
      specs.method.radius = "dom";
    }
  }

  // Accents: big coloured fills (a hero band) would drown out a link colour, so cap fill weight.
  const families2 = accentFamilies(
    samples.colors.flatMap(([css, w, role]) => {
      const rgb = parseColor(css);
      return rgb ? [[rgb, role === "fill" ? Math.min(w, 400) : w] as [Rgb, number]] : [];
    }),
  );
  specs.accentCount = families2.length;
  specs.method.accentCount = "dom";
  if (families2.length) {
    specs.accents = families2.slice(0, 4).map((f) => f.hex);
    specs.method.accents = "dom";
  }

  const palette = paletteOf(samples, families2[0]?.hex);
  if (palette) {
    specs.palette = palette;
    specs.method.palette = "dom";
  }

  if (samples.controls.length >= 3) {
    specs.controlHeight = median(samples.controls);
    specs.method.controlHeight = "dom";
  }
  return specs;
}

/**
 * Accent families from the screenshot itself, for screens that can't be measured again. Charts
 * and photos count here too, so this is only a fallback and is marked `screenshot`.
 */
export async function screenshotAccents(
  image: string | Buffer,
): Promise<Pick<ScreenSpecs, "accentCount" | "accents">> {
  const { data, info } = await sharp(image)
    .resize(240, 150, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const samples: [Rgb, number][] = [];
  for (let i = 0; i < info.width * info.height; i++) {
    samples.push([{ r: data[i * 3] ?? 0, g: data[i * 3 + 1] ?? 0, b: data[i * 3 + 2] ?? 0 }, 1]);
  }
  const families = accentFamilies(samples, 0.08);
  return {
    accentCount: families.length,
    ...(families.length ? { accents: families.slice(0, 4).map((f) => f.hex) } : {}),
  };
}
