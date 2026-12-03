/** Targeted technical-audit repairs layered over the shared HTTP policy. */
import {
  cacheControlForPath as baseCacheControlForPath,
  canonicalRedirectUrl as baseCanonicalRedirectUrl,
  PUBLIC_CACHE_CONTROL,
} from "./http-policy.ts";

export function canonicalRedirectUrl(requestUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(requestUrl);
  } catch {
    return null;
  }
  if (url.hostname === "kesai.dev" && url.protocol === "http:") {
    url.protocol = "https:";
    return url.toString();
  }
  return baseCanonicalRedirectUrl(requestUrl);
}

export function cacheControlForPath(pathname: string): string | null {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  if (path === "/about" || path.startsWith("/about/")) {
    return PUBLIC_CACHE_CONTROL;
  }
  return baseCacheControlForPath(pathname);
}
