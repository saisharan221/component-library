/**
 * Edge response policy for kesai.dev: canonical host, security headers, and cache.
 * Pure so the Worker middleware and the tests share one implementation.
 */

/**
 * Public SSR pages: browsers always revalidate, and the edge keeps a page for at most two minutes
 * (60s fresh + 60s stale). HTML names hashed `/assets/*` files that a deploy removes, so a long
 * edge lifetime would serve pages whose CSS and JS no longer exist. Deploys also purge the zone.
 */
export const PUBLIC_CACHE_CONTROL = "public, max-age=0, s-maxage=60, stale-while-revalidate=60";
export const NO_STORE = "no-store";

export const HSTS = "max-age=31536000; includeSubDomains";
export const PERMISSIONS_POLICY = "camera=(), microphone=(), geolocation=(), payment=(), usb=()";

const APEX_HOST = "kesai.dev";
const WWW_HOST = "www.kesai.dev";

export interface SecurityHeaderInput {
  /** Request URL, used to decide HSTS and CSP (production hosts only). */
  requestUrl: string;
  /** Preview iframe origin, included in `frame-src` and `img-src`. */
  previewOrigin: string;
  /** When Clerk is configured, allow its script, connect, and frame hosts. */
  clerkEnabled: boolean;
  /** Optional Clerk publishable key, used to derive custom Frontend API / Account Portal origins. */
  clerkPublishableKey?: string | null;
  /** WordPress.com blog origin (`CMS_ORIGIN`); when set, its image and avatar hosts are allowed. */
  cmsOrigin?: string | null;
  /** When Webflow CMS is configured, allow Webflow CDN image hosts in `img-src`. */
  webflowEnabled?: boolean;
  /** When Google Tag Manager is configured, allow GTM and GA4 hosts. */
  gtmEnabled?: boolean;
}

/**
 * Image hosts for WordPress.com content: the CMS origin itself, the Photon/files CDNs that serve
 * featured and inline images, and Gravatar (author avatars).
 */
export const WORDPRESS_IMAGE_HOSTS = [
  "https://*.wp.com",
  "https://*.files.wordpress.com",
  "https://*.wordpress.com",
  "https://secure.gravatar.com",
  "https://*.gravatar.com",
] as const;

/** Image hosts for Webflow CMS featured and rich-text media assets. */
export const WEBFLOW_IMAGE_HOSTS = [
  "https://cdn.prod.website-files.com",
  "https://assets-global.website-files.com",
  "https://uploads-ssl.webflow.com",
] as const;

/** Script, beacon, and noscript iframe hosts for Google Tag Manager, GA4, and analytics pixels. */
export const GTM_SCRIPT_HOSTS = [
  "https://www.googletagmanager.com",
  "https://www.google-analytics.com",
  "https://api.videntic.com",
] as const;

export const GTM_BEACON_HOSTS = [
  "https://www.googletagmanager.com",
  "https://www.google-analytics.com",
  "https://*.google-analytics.com",
  "https://*.analytics.google.com",
  "https://api.videntic.com",
] as const;

export const GTM_FRAME_HOSTS = ["https://www.googletagmanager.com"] as const;

/** 301 target for `https://www.kesai.dev/*`, or null when the host should stay. */
export function canonicalRedirectUrl(requestUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(requestUrl);
  } catch {
    return null;
  }
  if (url.hostname !== WWW_HOST) return null;
  url.protocol = "https:";
  url.hostname = APEX_HOST;
  return url.toString();
}

function isPublicHttps(requestUrl: string): boolean {
  try {
    const url = new URL(requestUrl);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "[::1]" ||
      host.endsWith(".localhost")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function originOf(value: string, fallback: string): string;
function originOf(value: string, fallback: null): string | null;
function originOf(value: string, fallback: string | null): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return fallback;
    return url.origin;
  } catch {
    return fallback;
  }
}

/** Decode custom Clerk Frontend API (+ Account Portal) origins from a publishable key (`pk_*_...`). */
export function clerkOriginsFromPublishableKey(publishableKey?: string | null): string[] {
  const key = publishableKey?.trim();
  if (!key) return [];
  const parts = key.split("_");
  if (parts.length < 3 || parts[0] !== "pk") return [];
  const encoded = parts.slice(2).join("_");
  try {
    const padded = encoded + "=".repeat((4 - (encoded.length % 4)) % 4);
    const decoded = atob(padded).replace(/\$+$/, "").trim().toLowerCase();
    if (!/^[a-z0-9.-]+$/.test(decoded) || !decoded.includes(".")) return [];
    const origins = [`https://${decoded}`];
    if (decoded.startsWith("clerk.")) {
      origins.push(`https://accounts.${decoded.slice("clerk.".length)}`);
    }
    return origins;
  } catch {
    return [];
  }
}

/** Where /design's benchmark builds live (public/media/design/builds), framed by that page. */
export const DESIGN_BUILDS_PATH = "/media/design/builds/";

/** CSP for the marketing/app origin. Preview documents use a separate frame-ancestors policy. */
export function contentSecurityPolicy(input: SecurityHeaderInput): string {
  const preview = originOf(input.previewOrigin, "https://previews.kesai.dev");
  // Our own benchmark builds on /design, path-scoped: they are framed sandboxed (scripts only, no
  // same-origin access), so nothing else on this origin can be framed.
  const self = originOf(input.requestUrl, null);
  const frameSrc = [preview, ...(self ? [`${self}${DESIGN_BUILDS_PATH}`] : [])];
  const scriptSrc = ["'self'", "'unsafe-inline'"];
  const connectSrc = ["'self'", preview, "https://mcp.kesai.dev"];
  const imgSrc = ["'self'", "data:", "blob:", preview];
  const fontSrc = ["'self'"];
  if (input.clerkEnabled) {
    const customClerkOrigins = clerkOriginsFromPublishableKey(input.clerkPublishableKey);
    // Only allow Clerk's shared dev domain wildcard when no custom Clerk domain is configured.
    const clerkDevWildcard = customClerkOrigins.length ? [] : ["https://*.clerk.accounts.dev"];
    frameSrc.push(
      ...customClerkOrigins,
      ...clerkDevWildcard,
      "https://*.clerk.com",
      "https://challenges.cloudflare.com",
    );
    scriptSrc.push(
      ...customClerkOrigins,
      ...clerkDevWildcard,
      "https://*.clerk.com",
      "https://challenges.cloudflare.com",
    );
    connectSrc.push(
      ...customClerkOrigins,
      ...clerkDevWildcard,
      "https://*.clerk.com",
      "https://*.protect.clerk.com:*",
      "https://clerk-telemetry.com",
      "https://challenges.cloudflare.com",
    );
    imgSrc.push(...customClerkOrigins, "https://img.clerk.com");
    fontSrc.push("data:");
  }
  if (input.cmsOrigin?.trim()) {
    const cms = originOf(input.cmsOrigin.trim(), null);
    for (const host of [...(cms ? [cms] : []), ...WORDPRESS_IMAGE_HOSTS]) {
      if (!imgSrc.includes(host)) imgSrc.push(host);
    }
  }
  if (input.webflowEnabled) {
    for (const host of WEBFLOW_IMAGE_HOSTS) {
      if (!imgSrc.includes(host)) imgSrc.push(host);
    }
  }
  if (input.gtmEnabled) {
    for (const host of GTM_SCRIPT_HOSTS) {
      if (!scriptSrc.includes(host)) scriptSrc.push(host);
    }
    for (const host of GTM_BEACON_HOSTS) {
      if (!connectSrc.includes(host)) connectSrc.push(host);
      if (!imgSrc.includes(host)) imgSrc.push(host);
    }
    for (const host of GTM_FRAME_HOSTS) {
      if (!frameSrc.includes(host)) frameSrc.push(host);
    }
  }
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imgSrc.join(" ")}`,
    `font-src ${fontSrc.join(" ")}`,
    `connect-src ${connectSrc.join(" ")}`,
    `frame-src ${frameSrc.join(" ")}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ].join("; ");
}

/**
 * Security headers for a Kesai response.
 * HSTS and CSP are sent on all public HTTPS hosts (including self-hosted HTTPS deployments),
 * while skipping localhost so local `vite dev` is not pinned to HTTPS or blocked from HMR.
 */
export function securityHeaders(input: SecurityHeaderInput): Record<string, string> {
  const headers: Record<string, string> = {
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "x-frame-options": "DENY",
    "permissions-policy": PERMISSIONS_POLICY,
  };
  if (isPublicHttps(input.requestUrl)) {
    headers["strict-transport-security"] = HSTS;
    headers["content-security-policy"] = contentSecurityPolicy(input);
  }
  return headers;
}

/** Cache-Control for the public SSR surface, or null when the handler owns the header. */
export function cacheControlForPath(pathname: string): string | null {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  if (
    path === "/api/health" ||
    path === "/shortlist" ||
    path === "/submit" ||
    path === "/agent/claim" ||
    path === "/api/agent/auth" ||
    path === "/api/agent/claim" ||
    path === "/oauth/token" ||
    path === "/oauth/revoke" ||
    // Search result pages are per-query and noindex; never cache them at the edge.
    path === "/search"
  ) {
    return NO_STORE;
  }
  if (
    path === "/" ||
    path === "/compare" ||
    path === "/components" ||
    path === "/libraries" ||
    path === "/sites" ||
    path === "/design" ||
    path === "/about" ||
    path === "/sitemap.xml" ||
    path === "/llms.txt" ||
    path === "/blog" ||
    path === "/blog/rss.xml" ||
    path.startsWith("/blog/") ||
    path.startsWith("/compare/") ||
    path.startsWith("/components/") ||
    path.startsWith("/libraries/") ||
    path.startsWith("/sites/") ||
    path.startsWith("/design/") ||
    path.startsWith("/about/") ||
    path.startsWith("/c/")
  ) {
    return PUBLIC_CACHE_CONTROL;
  }
  return null;
}

/** RFC 8288 / RFC 9727 agent-discovery Link headers for HTML and Markdown page responses. */
export const DISCOVERY_LINK_HEADER = [
  '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"',
  '</openapi.json>; rel="service-desc"; type="application/openapi+json"',
  '</llms.txt>; rel="service-doc"; type="text/markdown"',
  '</.well-known/mcp/server-card.json>; rel="describedby"; type="application/json"',
  '</.well-known/agent-skills/index.json>; rel="describedby"; type="application/json"',
  '</.well-known/ai-catalog.json>; rel="describedby"; type="application/json"',
].join(", ");

const PAGE_PREFIXES = [
  "/compare",
  "/components",
  "/libraries",
  "/sites",
  "/c",
  "/about",
  "/submit",
  "/blog",
];

/** Non-HTML documents under a page prefix (feeds), which never negotiate Markdown. */
const NON_PAGE_PATHS = new Set(["/blog/rss.xml"]);

/** True for public HTML page routes that support agent Link headers and Markdown negotiation. */
export function isAgentPagePath(pathname: string): boolean {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  if (path === "/") return true;
  if (path.startsWith("/api/") || path.startsWith("/.well-known/") || path.startsWith("/assets/")) {
    return false;
  }
  if (NON_PAGE_PATHS.has(path)) return false;
  return PAGE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/**
 * Parse an HTTP `Accept` header and return true when the caller explicitly requests
 * `text/markdown` at quality >= `text/html` (browsers and wildcard clients stay on HTML).
 */
export function prefersMarkdown(acceptHeader: string | null): boolean {
  if (!acceptHeader) return false;
  let mdQ = -1;
  let htmlQ = -1;
  for (const part of acceptHeader.split(",")) {
    const segments = part.trim().split(";");
    const type = segments[0]?.trim().toLowerCase();
    if (type !== "text/markdown" && type !== "text/html") continue;
    let q = 1;
    for (let i = 1; i < segments.length; i++) {
      const param = segments[i]?.trim().toLowerCase() ?? "";
      if (param.startsWith("q=")) {
        const parsed = Number.parseFloat(param.slice(2));
        q = Number.isFinite(parsed) ? Math.max(0, Math.min(1, parsed)) : 0;
      }
    }
    if (type === "text/markdown") mdQ = Math.max(mdQ, q);
    if (type === "text/html") htmlQ = Math.max(htmlQ, q);
  }
  return mdQ > 0 && mdQ >= htmlQ;
}
