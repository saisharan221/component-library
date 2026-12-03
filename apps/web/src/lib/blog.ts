// Client-safe helpers for the `/blog` pages (formatting and WordPress.com image sizing).

/** `3 Dec 2026` in UTC, or null for a missing or unparseable timestamp. */
export function formatBlogDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** True when an article was modified more than a day after it was published. */
export function wasUpdated(publishedAt: string, updatedAt: string): boolean {
  const published = Date.parse(publishedAt);
  const updated = Date.parse(updatedAt);
  if (!Number.isFinite(published) || !Number.isFinite(updated)) return false;
  return updated - published > 24 * 60 * 60 * 1000;
}

function resizable(url: URL): boolean {
  const host = url.hostname;
  return (
    host.endsWith(".files.wordpress.com") ||
    host.endsWith(".wp.com") ||
    (host.endsWith(".wordpress.com") && url.pathname.startsWith("/wp-content/"))
  );
}

/**
 * A WordPress.com image at `width` CSS pixels. WordPress.com's image CDN resizes on `?w=`, so cards
 * never download a 2000px original. Other hosts are returned unchanged.
 */
export function blogImageUrl(src: string, width: number): string {
  try {
    const url = new URL(src);
    if (!resizable(url)) return src;
    url.searchParams.set("w", String(Math.round(width)));
    return url.toString();
  } catch {
    return src;
  }
}

/** `srcset` for a WordPress.com image (1x and 2x of `width`), or undefined for other hosts. */
export function blogImageSrcSet(src: string, width: number): string | undefined {
  try {
    if (!resizable(new URL(src))) return undefined;
  } catch {
    return undefined;
  }
  return `${blogImageUrl(src, width)} 1x, ${blogImageUrl(src, width * 2)} 2x`;
}
