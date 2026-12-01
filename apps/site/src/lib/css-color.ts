// Theme colours as RGB for canvas and WebGL. Tokens are written in oklch; a 1×1 canvas converts
// whatever the browser can paint into sRGB bytes.
let probe: CanvasRenderingContext2D | null = null;

/** The current value of a CSS custom property (on :root, or on `el` for a scoped theme), as
 *  [r, g, b] in 0–1. */
export function tokenRgb(name: string, el: Element = document.documentElement): [number, number, number] {
  const value = getComputedStyle(el).getPropertyValue(name).trim() || "black";
  probe ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!probe) return [0, 0, 0];
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = "#000";
  probe.fillStyle = value;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

export const rgbCss = ([r, g, b]: [number, number, number], a = 1) => `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)} / ${a})`;

export const isLight = () => document.documentElement.dataset.theme === "light";
export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
