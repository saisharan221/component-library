// The icon-only rail is gone: every page now shares the unified <Header />, so moving between the
// landing page and the platform pages never changes the chrome. What remains is the path helper
// (still handy for analytics or page-level tweaks) and an inert `RAIL_PAD` kept so any stale
// import keeps compiling without adding a dead left margin.
import { isActivePath } from "./Header.tsx";

export const PLATFORM_PREFIXES = [
  "/compare",
  "/components",
  "/libraries",
  "/sites",
  "/c",
  "/shortlist",
  "/submit",
] as const;

/** Whether a path is one of the platform (catalogue) pages rather than marketing/about. */
export function isPlatformPath(pathname: string): boolean {
  return PLATFORM_PREFIXES.some((p) => isActivePath(pathname, p));
}

/** @deprecated The rail was removed; platform pages need no extra left padding. */
export const RAIL_PAD = "";
