// Client-safe helpers for /sites (no database imports).
import { encodePathSegment } from "./seo.ts";

/** `/sites/<slug>`, or the deep link to one part: `/sites/<slug>?part=<screen>/<part>`. */
export function sitePath(slug: string, partKey?: string): string {
  const base = `/sites/${encodePathSegment(slug)}`;
  return partKey ? `${base}?part=${encodeURIComponent(partKey)}` : base;
}

/** "3 Dec 2026" in UTC, the same on the server and in every browser. */
export function captureDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      });
}

/** `plausible.io/plausible.io` from a full URL, for credits. */
export function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname.replace(/\/+$/, "");
    return `${u.hostname.replace(/^www\./, "")}${path.length > 32 ? `${path.slice(0, 31)}…` : path}`;
  } catch {
    return url;
  }
}
