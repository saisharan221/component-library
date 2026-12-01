// Theme colours as RGB for canvas drawing. Tokens are written in oklch; a 1×1 canvas converts
// whatever the browser can paint into sRGB bytes. Browser-only: call from effects, never on render.

export type Rgb = readonly [number, number, number];

let probe: CanvasRenderingContext2D | null = null;

/** The current value of a CSS custom property (on :root, or on `el` for a scoped theme), as
 *  [r, g, b] in 0–1. */
export function tokenRgb(name: string, el: Element = document.documentElement): Rgb {
  const value = getComputedStyle(el).getPropertyValue(name).trim() || "black";
  probe ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!probe) return [0, 0, 0];
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = "#000";
  probe.fillStyle = value;
  probe.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = probe.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

export function rgbCss([r, g, b]: Rgb, alpha = 1): string {
  return `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)} / ${alpha})`;
}

export function isLight(): boolean {
  return document.documentElement.dataset.theme === "light";
}

export function reducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}
