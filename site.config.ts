// The single source of site identity, URLs and origins. Nothing else hard-codes these.
// Override per environment with the matching env var (e.g. SITE_URL in CI).
const env = (typeof process !== "undefined" ? process.env : {}) as Record<string, string | undefined>;

export const SITE_NAME = env.SITE_NAME ?? "CompareComponents";
export const SITE_TAGLINE = "Every component, compared side by side across libraries.";
export const SITE_URL = env.SITE_URL ?? "http://localhost:4321";
export const PREVIEW_ORIGIN = env.PREVIEW_ORIGIN ?? "http://localhost:4401";
export const WP_API_URL = env.WP_API_URL ?? "http://localhost:8088";
export const GITHUB_REPO = "saisharan221/component-library";

export const PORTS = {
  site: Number(new URL(SITE_URL).port || 4321),
  previews: Number(new URL(PREVIEW_ORIGIN).port || 4401),
  wordpress: Number(new URL(WP_API_URL).port || 8088),
} as const;

export default { SITE_NAME, SITE_TAGLINE, SITE_URL, PREVIEW_ORIGIN, WP_API_URL, GITHUB_REPO, PORTS };
