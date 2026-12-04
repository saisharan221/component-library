/**
 * Clerk OAuth 2.1 + Bearer token authentication for the Kesai MCP Worker.
 *
 * Uses pure Web Standards (`crypto.subtle` + `fetch`) so it runs natively on Cloudflare Workers
 * with zero Node-only dependencies:
 * - Verifies Clerk RS256 JWTs (OAuth JWTs and Clerk session tokens) against `${CLERK_ISSUER}/.well-known/jwks.json`.
 * - Verifies opaque Clerk OAuth 2.1 access tokens (`oat_...`) via Clerk's Backend API
 *   (`POST /v1/oauth_applications/access_tokens/verify`), falling back to `${CLERK_ISSUER}/oauth/userinfo`
 *   when `CLERK_SECRET_KEY` is omitted.
 */

import { agentRegistrations, agentTokens, eq, withDbClient } from "@cc/db";
import { type ClerkAuthConfig, connectionString, type Env } from "./env.ts";

export interface AuthenticatedPrincipal {
  userId: string;
  clientId?: string;
  scopes: string[];
  tokenType: "jwt" | "oauth_token" | "agent_token";
}

export interface AgentTokenRecord {
  registrationId: string;
  claimedByClerkUserId: string | null;
  scopes: string[];
  expiresAt: Date;
  revoked: boolean;
}

export type AgentTokenLookup = (tokenHash: string) => Promise<AgentTokenRecord | null>;

export type AuthVerificationResult =
  | { ok: true; principal: AuthenticatedPrincipal }
  | { ok: false; error: "invalid_token" | "insufficient_scope"; description: string };

interface JwkRsaKey extends JsonWebKey {
  kid?: string;
  kty?: string;
  alg?: string;
  use?: string;
}

interface JwksCacheEntry {
  keys: JwkRsaKey[];
  expiresAt: number;
}

const JWKS_TTL_MS = 5 * 60 * 1000;
const AGENT_TOKEN_CACHE_TTL_MS = 60 * 1000;
const AGENT_TOKEN_CACHE_MAX = 500;
const AUTH_FETCH_TIMEOUT_MS = 5000;
const CLOCK_SKEW_SECONDS = 5;
const jwksCache = new Map<string, JwksCacheEntry>();
const agentTokenCache = new Map<string, { principal: AuthenticatedPrincipal; expiresAt: number }>();

export function clearJwksCache() {
  jwksCache.clear();
  agentTokenCache.clear();
}

export function isAgentBearerToken(token: string): boolean {
  return token.startsWith("ksm_") && token.length >= 20 && token.length <= 256;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function extractBearerToken(authorization: string | undefined): string | null {
  if (!authorization) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(authorization.trim());
  return match?.[1] ?? null;
}

export function protectedResourceMetadataUrl(requestUrl: string): string {
  const url = new URL("/.well-known/oauth-protected-resource", requestUrl);
  if (url.hostname !== "localhost" && url.hostname !== "127.0.0.1" && url.hostname !== "[::1]") {
    url.protocol = "https:";
  }
  return url.toString();
}

export function buildProtectedResourceMetadata(
  resourceUrl: string,
  issuer: string,
  siteUrl: string,
) {
  const base = siteUrl.replace(/\/+$/, "");
  const servers = issuer === base ? [issuer] : [issuer, base];
  return {
    resource: resourceUrl,
    authorization_servers: servers,
    scopes_supported: ["openid", "profile", "email", "mcp:read"],
    bearer_methods_supported: ["header"],
    resource_documentation: `${base}/auth.md`,
  };
}

export function buildAuthorizationServerFallback(issuer: string) {
  const base = issuer.replace(/\/+$/, "");
  return {
    issuer: base,
    authorization_endpoint: `${base}/oauth/authorize`,
    token_endpoint: `${base}/oauth/token`,
    revocation_endpoint: `${base}/oauth/token/revoke`,
    userinfo_endpoint: `${base}/oauth/userinfo`,
    jwks_uri: `${base}/.well-known/jwks.json`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["client_secret_basic", "client_secret_post", "none"],
    scopes_supported: ["openid", "profile", "email"],
    code_challenge_methods_supported: ["S256"],
  };
}

export function buildWwwAuthenticateHeader(
  requestUrl: string,
  error?: string,
  description?: string,
): string {
  const parts = [
    'Bearer realm="Kesai MCP"',
    `resource_metadata="${protectedResourceMetadataUrl(requestUrl)}"`,
    'scope="openid profile email"',
  ];
  if (error) parts.push(`error="${error.replace(/"/g, "")}"`);
  if (description) parts.push(`error_description="${description.replace(/"/g, "'")}"`);
  return parts.join(", ");
}

function decodeBase64UrlBytes(segment: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) return null;
  const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> | null {
  const bytes = decodeBase64UrlBytes(segment);
  if (!bytes) return null;
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function allowedAudiences(resourceUrl: string, siteUrl: string): Set<string> {
  const set = new Set<string>();
  const add = (raw: string) => {
    const trimmed = raw.replace(/\/+$/, "");
    if (!trimmed) return;
    set.add(trimmed);
    try {
      set.add(new URL(trimmed).origin);
    } catch {
      // Ignore malformed URLs.
    }
  };
  add(resourceUrl);
  add(siteUrl);
  return set;
}

function audienceMatches(audClaim: unknown, allowed: Set<string>): boolean {
  if (audClaim === undefined || audClaim === null) return true;
  const values = Array.isArray(audClaim)
    ? audClaim.filter((v): v is string => typeof v === "string")
    : typeof audClaim === "string"
      ? [audClaim]
      : [];
  if (values.length === 0) return true;
  return values.some((v) => allowed.has(v.replace(/\/+$/, "")));
}

function parseScopes(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
  }
  if (typeof raw === "string") {
    return raw
      .split(/\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

async function fetchWithTimeout(
  fetchFn: typeof fetch,
  url: string,
  init?: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AUTH_FETCH_TIMEOUT_MS);
  try {
    return await fetchFn(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function loadJwks(
  issuer: string,
  fetchFn: typeof fetch,
  forceRefresh = false,
): Promise<JwkRsaKey[]> {
  const jwksUrl = `${issuer}/.well-known/jwks.json`;
  const now = Date.now();
  const cached = jwksCache.get(jwksUrl);
  if (!forceRefresh && cached && cached.expiresAt > now) {
    return cached.keys;
  }
  const res = await fetchWithTimeout(fetchFn, jwksUrl, {
    headers: { accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`JWKS fetch failed with HTTP ${res.status}`);
  }
  const data = (await res.json()) as { keys?: unknown };
  if (!Array.isArray(data.keys)) {
    throw new Error("JWKS payload missing keys array");
  }
  const keys = data.keys.filter((k): k is JwkRsaKey =>
    Boolean(k && typeof k === "object" && (k as JwkRsaKey).kty === "RSA"),
  );
  jwksCache.set(jwksUrl, { keys, expiresAt: now + JWKS_TTL_MS });
  return keys;
}

async function verifyJwtToken(
  token: string,
  config: ClerkAuthConfig,
  resourceUrl: string,
  siteUrl: string,
  fetchFn: typeof fetch,
): Promise<AuthVerificationResult> {
  const parts = token.split(".");
  if (parts.length !== 3) {
    return { ok: false, error: "invalid_token", description: "Malformed JWT." };
  }
  const [headerSeg, payloadSeg, sigSeg] = parts;
  if (!headerSeg || !payloadSeg || !sigSeg) {
    return { ok: false, error: "invalid_token", description: "Malformed JWT." };
  }
  const header = decodeBase64UrlJson(headerSeg);
  const payload = decodeBase64UrlJson(payloadSeg);
  const signature = decodeBase64UrlBytes(sigSeg);
  if (!header || !payload || !signature) {
    return { ok: false, error: "invalid_token", description: "Malformed JWT encoding." };
  }

  if (header.alg !== "RS256") {
    return { ok: false, error: "invalid_token", description: "Unsupported JWT algorithm." };
  }
  const issuer = typeof payload.iss === "string" ? payload.iss.replace(/\/+$/, "") : "";
  if (issuer !== config.issuer) {
    return { ok: false, error: "invalid_token", description: "Token issuer mismatch." };
  }
  const sub = typeof payload.sub === "string" ? payload.sub.trim() : "";
  if (!sub) {
    return { ok: false, error: "invalid_token", description: "Token subject missing." };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = typeof payload.exp === "number" ? payload.exp : 0;
  if (!exp || nowSec >= exp + CLOCK_SKEW_SECONDS) {
    return { ok: false, error: "invalid_token", description: "Token expired." };
  }
  if (typeof payload.nbf === "number" && nowSec + CLOCK_SKEW_SECONDS < payload.nbf) {
    return { ok: false, error: "invalid_token", description: "Token not yet valid." };
  }
  if (!audienceMatches(payload.aud, allowedAudiences(resourceUrl, siteUrl))) {
    return { ok: false, error: "invalid_token", description: "Token audience mismatch." };
  }

  const kid = typeof header.kid === "string" ? header.kid : undefined;
  let keys: JwkRsaKey[];
  try {
    keys = await loadJwks(config.issuer, fetchFn, false);
  } catch {
    return { ok: false, error: "invalid_token", description: "Unable to load signing keys." };
  }

  let jwk = kid ? keys.find((k) => k.kid === kid) : keys[0];
  if (!jwk && kid) {
    try {
      keys = await loadJwks(config.issuer, fetchFn, true);
      jwk = keys.find((k) => k.kid === kid);
    } catch {
      return { ok: false, error: "invalid_token", description: "Unable to refresh signing keys." };
    }
  }
  if (!jwk) {
    return { ok: false, error: "invalid_token", description: "Unknown signing key." };
  }

  try {
    const cryptoKey = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const signingInput = new TextEncoder().encode(`${headerSeg}.${payloadSeg}`);
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      cryptoKey,
      signature as BufferSource,
      signingInput,
    );
    if (!valid) {
      return { ok: false, error: "invalid_token", description: "Invalid token signature." };
    }
  } catch {
    return { ok: false, error: "invalid_token", description: "Token verification failed." };
  }

  return {
    ok: true,
    principal: {
      userId: sub,
      clientId: typeof payload.azp === "string" ? payload.azp : undefined,
      scopes: parseScopes(payload.scope ?? payload.scp),
      tokenType: "jwt",
    },
  };
}

async function verifyOpaqueOAuthToken(
  token: string,
  config: ClerkAuthConfig,
  resourceUrl: string,
  siteUrl: string,
  fetchFn: typeof fetch,
): Promise<AuthVerificationResult> {
  if (config.secretKey) {
    let res: Response;
    try {
      res = await fetchWithTimeout(
        fetchFn,
        `${config.apiUrl}/v1/oauth_applications/access_tokens/verify`,
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${config.secretKey}`,
            "content-type": "application/json",
            accept: "application/json",
          },
          body: JSON.stringify({ secret: token }),
        },
      );
    } catch {
      return { ok: false, error: "invalid_token", description: "Token verification unreachable." };
    }
    if (!res.ok) {
      return { ok: false, error: "invalid_token", description: "OAuth access token is invalid." };
    }
    const data = (await res.json()) as Record<string, unknown>;
    if (data.active !== true) {
      return { ok: false, error: "invalid_token", description: "OAuth access token is inactive." };
    }
    const subject = typeof data.subject === "string" ? data.subject.trim() : "";
    if (!subject) {
      return { ok: false, error: "invalid_token", description: "OAuth token subject missing." };
    }
    if (typeof data.expiration === "number") {
      // Clerk returns epoch seconds or milliseconds depending on API version; normalize.
      const expMs = data.expiration > 1e12 ? data.expiration : data.expiration * 1000;
      if (Date.now() >= expMs + CLOCK_SKEW_SECONDS * 1000) {
        return { ok: false, error: "invalid_token", description: "OAuth access token expired." };
      }
    }
    if (!audienceMatches(data.aud ?? data.audience, allowedAudiences(resourceUrl, siteUrl))) {
      return { ok: false, error: "invalid_token", description: "OAuth token audience mismatch." };
    }
    return {
      ok: true,
      principal: {
        userId: subject,
        clientId: typeof data.client_id === "string" ? data.client_id : undefined,
        scopes: parseScopes(data.scopes),
        tokenType: "oauth_token",
      },
    };
  }

  // Fallback when CLERK_SECRET_KEY is not configured: verify against Clerk's OIDC userinfo endpoint.
  let res: Response;
  try {
    res = await fetchWithTimeout(fetchFn, `${config.issuer}/oauth/userinfo`, {
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
    });
  } catch {
    return { ok: false, error: "invalid_token", description: "Token verification unreachable." };
  }
  if (!res.ok) {
    return { ok: false, error: "invalid_token", description: "OAuth access token is invalid." };
  }
  const data = (await res.json()) as Record<string, unknown>;
  const sub = typeof data.sub === "string" ? data.sub.trim() : "";
  if (!sub) {
    return { ok: false, error: "invalid_token", description: "OAuth userinfo missing subject." };
  }
  return {
    ok: true,
    principal: { userId: sub, scopes: [], tokenType: "oauth_token" },
  };
}

/** Verify a Clerk Bearer token (RS256 JWT or opaque OAuth 2.1 access token). */
export async function verifyClerkBearerToken(
  token: string,
  config: ClerkAuthConfig,
  resourceUrl: string,
  siteUrl: string,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<AuthVerificationResult> {
  if (!token || token.length > 8192) {
    return { ok: false, error: "invalid_token", description: "Invalid Bearer token." };
  }
  if (token.split(".").length === 3) {
    return verifyJwtToken(token, config, resourceUrl, siteUrl, fetchFn);
  }
  return verifyOpaqueOAuthToken(token, config, resourceUrl, siteUrl, fetchFn);
}

/** Look up a hashed Auth.md agent token in Postgres via Hyperdrive / DATABASE_URL. */
export function createDbAgentTokenLookup(env: Env): AgentTokenLookup | null {
  const conn = connectionString(env);
  if (!conn) return null;
  return async (tokenHash: string) => {
    return withDbClient(
      conn,
      async (db) => {
        const [row] = await db
          .select({
            registrationId: agentTokens.registrationId,
            scopes: agentTokens.scopes,
            expiresAt: agentTokens.expiresAt,
            tokenRevokedAt: agentTokens.revokedAt,
            regRevokedAt: agentRegistrations.revokedAt,
            claimedByClerkUserId: agentRegistrations.claimedByClerkUserId,
          })
          .from(agentTokens)
          .innerJoin(agentRegistrations, eq(agentTokens.registrationId, agentRegistrations.id))
          .where(eq(agentTokens.tokenHash, tokenHash))
          .limit(1);
        if (!row) return null;
        return {
          registrationId: row.registrationId,
          claimedByClerkUserId: row.claimedByClerkUserId,
          scopes: row.scopes,
          expiresAt: row.expiresAt,
          revoked: Boolean(row.tokenRevokedAt || row.regRevokedAt),
        };
      },
      { max: 1 },
    );
  };
}

/** Verify a Kesai Auth.md autonomous agent Bearer token (`ksm_...`) with a 60s isolate cache. */
export async function verifyAgentBearerToken(
  token: string,
  lookup: AgentTokenLookup | null,
): Promise<AuthVerificationResult> {
  if (!isAgentBearerToken(token)) {
    return { ok: false, error: "invalid_token", description: "Malformed agent access token." };
  }
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  const cached = agentTokenCache.get(tokenHash);
  if (cached && cached.expiresAt > now) {
    return { ok: true, principal: cached.principal };
  }
  if (cached) agentTokenCache.delete(tokenHash);

  if (!lookup) {
    return {
      ok: false,
      error: "invalid_token",
      description: "Agent token verification is unavailable on this instance.",
    };
  }

  let record: AgentTokenRecord | null;
  try {
    record = await lookup(tokenHash);
  } catch {
    return {
      ok: false,
      error: "invalid_token",
      description: "Agent token verification unreachable.",
    };
  }

  if (!record || record.revoked) {
    return {
      ok: false,
      error: "invalid_token",
      description: "Agent access token is invalid or revoked.",
    };
  }
  if (record.expiresAt.getTime() <= now) {
    return { ok: false, error: "invalid_token", description: "Agent access token expired." };
  }

  const principal: AuthenticatedPrincipal = {
    userId: record.claimedByClerkUserId ?? `agent:${record.registrationId}`,
    clientId: record.registrationId,
    scopes: record.scopes,
    tokenType: "agent_token",
  };
  if (agentTokenCache.size >= AGENT_TOKEN_CACHE_MAX) {
    const oldest = agentTokenCache.keys().next().value;
    if (oldest) agentTokenCache.delete(oldest);
  }
  agentTokenCache.set(tokenHash, {
    principal,
    expiresAt: Math.min(now + AGENT_TOKEN_CACHE_TTL_MS, record.expiresAt.getTime()),
  });
  return { ok: true, principal };
}
