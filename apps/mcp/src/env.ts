/** Cloudflare Workers bindings and vars for the Kesai MCP worker (see `wrangler.jsonc`). */
export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  SITE_NAME?: string;
  SITE_URL?: string;
  PREVIEW_ORIGIN?: string;
  /** Comma-separated browser origins allowed to call `/mcp` (in addition to `SITE_URL` and self). */
  ALLOWED_ORIGINS?: string;
  /** Plain connection string fallback (local dev / `wrangler secret put DATABASE_URL`). */
  DATABASE_URL?: string;
  /** Cloudflare Hyperdrive binding to Supabase Postgres (preferred when bound). */
  HYPERDRIVE?: { readonly connectionString: string };
  /** Workers Rate Limiting binding, keyed by client IP. */
  MCP_RATE_LIMITER?: RateLimiter;
  /** Clerk OAuth 2.1 / OIDC issuer URL (e.g. `https://clerk.kesai.dev`). Enables Bearer auth on `/mcp`. */
  CLERK_ISSUER?: string;
  /** Clerk Backend API secret key (`wrangler secret put CLERK_SECRET_KEY`), used to verify opaque OAuth tokens. */
  CLERK_SECRET_KEY?: string;
  /** Optional Clerk Backend API base URL override (defaults to `https://api.clerk.com`, used in tests). */
  CLERK_API_URL?: string;
}

export interface ClerkAuthConfig {
  issuer: string;
  secretKey: string | null;
  apiUrl: string;
}

export interface SiteConfig {
  siteName: string;
  siteUrl: string;
  previewOrigin: string;
}

const DEFAULT_SITE: SiteConfig = {
  siteName: "Kesai",
  siteUrl: "https://kesai.dev",
  previewOrigin: "https://previews.kesai.dev",
};

function cleanUrl(value: string | undefined, fallback: string): string {
  const raw = value?.trim();
  if (!raw) return fallback;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return fallback;
    return url.toString().replace(/\/+$/, "");
  } catch {
    return fallback;
  }
}

export function siteConfig(env: Env | undefined): SiteConfig {
  return {
    siteName: env?.SITE_NAME?.trim() || DEFAULT_SITE.siteName,
    siteUrl: cleanUrl(env?.SITE_URL, DEFAULT_SITE.siteUrl),
    previewOrigin: cleanUrl(env?.PREVIEW_ORIGIN, DEFAULT_SITE.previewOrigin),
  };
}

export function connectionString(env: Env | undefined): string | null {
  return env?.HYPERDRIVE?.connectionString || env?.DATABASE_URL?.trim() || null;
}

/** Returns normalized Clerk OAuth configuration when `CLERK_ISSUER` is configured, else null. */
export function clerkAuthConfig(env: Env | undefined): ClerkAuthConfig | null {
  const rawIssuer = env?.CLERK_ISSUER?.trim();
  if (!rawIssuer) return null;
  try {
    const parsed = new URL(rawIssuer);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const issuer = parsed.toString().replace(/\/+$/, "");
    const apiUrl = cleanUrl(env?.CLERK_API_URL, "https://api.clerk.com");
    const secretKey = env?.CLERK_SECRET_KEY?.trim() || null;
    return { issuer, secretKey, apiUrl };
  } catch {
    return null;
  }
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function isLoopbackHost(hostname: string): boolean {
  return LOOPBACK_HOSTS.has(hostname.toLowerCase());
}

function parseHttpOrigin(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (parsed.origin !== trimmed) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Validate a browser `Origin` header for `/mcp` per the MCP Streamable HTTP transport spec.
 * Allows configured `ALLOWED_ORIGINS`, `SITE_URL`'s origin, the request's own origin, and
 * loopback origins when the server itself is reached on loopback (local dev).
 */
export function isAllowedOrigin(origin: string, env: Env | undefined, requestUrl: string): boolean {
  const parsed = parseHttpOrigin(origin);
  if (!parsed) return false;

  const allowed = new Set<string>();
  const site = siteConfig(env);
  try {
    allowed.add(new URL(site.siteUrl).origin);
  } catch {
    // siteConfig already guarantees a valid URL; ignore defensively.
  }

  let reqUrl: URL | null = null;
  try {
    reqUrl = new URL(requestUrl);
    if (isLoopbackHost(reqUrl.hostname)) {
      allowed.add(reqUrl.origin);
      if (isLoopbackHost(parsed.hostname)) return true;
    } else {
      allowed.add(`https://${reqUrl.host}`);
    }
  } catch {
    // Ignore malformed request URLs.
  }

  for (const item of env?.ALLOWED_ORIGINS?.split(",") ?? []) {
    const valid = parseHttpOrigin(item);
    if (valid) allowed.add(valid.origin);
  }

  return allowed.has(parsed.origin);
}
