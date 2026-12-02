/**
 * Icon discovery from homepage HTML: apple-touch-icon (largest first), then rel=icon
 * (largest first), then /favicon.ico. Pure; no network.
 */
export function iconCandidates(html: string, base: string): string[] {
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
  const pick = (re: RegExp) =>
    links
      .filter((l) => re.test(l.match(/rel=["']([^"']+)["']/i)?.[1] ?? ""))
      .map((l) => ({
        href: l.match(/href=["']([^"']+)["']/i)?.[1],
        size: Number(l.match(/sizes=["'](\d+)/i)?.[1] ?? 0),
      }))
      .filter((x): x is { href: string; size: number } => Boolean(x.href))
      .sort((a, b) => b.size - a.size)
      .flatMap((x) => {
        try {
          return [new URL(x.href, base).toString()];
        } catch {
          return [];
        }
      });
  let favicon: string[] = [];
  try {
    favicon = [new URL("/favicon.ico", base).toString()];
  } catch {
    // invalid base URL
  }
  return [...new Set([...pick(/apple-touch-icon/i), ...pick(/(^|\s)icon(\s|$)/i), ...favicon])];
}

/** SVGs with <text> (often emoji) can abort the SVG renderer; skip them. */
export function isSvgWithText(buf: Uint8Array): boolean {
  const head = Buffer.from(buf.subarray(0, 512)).toString();
  return /<svg/i.test(head) && /<text/i.test(Buffer.from(buf).toString());
}

/**
 * R2 object key (and stored `libraries.logo_url`, relative to PREVIEW_ORIGIN).
 * The `128/` segment is the pixel size and a cache-buster: older objects at `logos/<slug>.png`
 * are 64px and cached for a day on the preview origin.
 */
export const LOGO_DIR = "logos/128";
export const logoKey = (slug: string) => `${LOGO_DIR}/${slug}.png`;
