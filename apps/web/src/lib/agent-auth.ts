/**
 * Auth.md autonomous agent registration, RFC 7523 assertion exchange, RFC 8628-style claim
 * ceremony, and RFC 7009 token revocation for Kesai.
 *
 * Pure Web Standards (`Request`/`Response` + `crypto.subtle`) backed by an injectable
 * `AgentAuthStore` so unit tests run completely in memory while production persists hashed
 * credentials in Postgres (`app.agent_registrations` / `app.agent_tokens`).
 */

export const AGENT_SCOPE_READ = "mcp:read";
export const AGENT_DEFAULT_SCOPES = [AGENT_SCOPE_READ] as const;

export const GRANT_TYPE_JWT_BEARER = "urn:ietf:params:oauth:grant-type:jwt-bearer";
export const GRANT_TYPE_CLAIM = "urn:workos:agent-auth:grant-type:claim";

export const PRE_CLAIM_ACCESS_TTL_SECONDS = 24 * 60 * 60; // 24 hours
export const POST_CLAIM_ACCESS_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
export const PRE_CLAIM_ASSERTION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
export const POST_CLAIM_ASSERTION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
export const CLAIM_WINDOW_TTL_SECONDS = 24 * 60 * 60; // 24 hours
export const CLAIM_ATTEMPT_TTL_SECONDS = 10 * 60; // 10 minutes
export const CLAIM_POLL_INTERVAL_SECONDS = 5;
export const MAX_CLAIM_CODE_FAILURES = 5;

const MAX_BODY_BYTES = 16 * 1024;

const CORS_AUTH_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "Accept, Authorization, Content-Type",
  "access-control-max-age": "86400",
} as const;

export interface AgentRegistrationRecord {
  id: string;
  registrationType: string;
  agentName: string | null;
  scopes: string[];
  assertionHash: string;
  assertionExpiresAt: Date;
  claimTokenHash: string | null;
  claimExpiresAt: Date | null;
  claimAttemptTokenHash: string | null;
  claimUserCodeHash: string | null;
  claimAttemptExpiresAt: Date | null;
  claimAttemptFailures: number;
  claimTargetEmail: string | null;
  claimedByClerkUserId: string | null;
  claimedAt: Date | null;
  claimRedeemedAt: Date | null;
  revokedAt: Date | null;
}

export interface AgentAuthStore {
  createRegistrationWithToken(input: {
    registration: {
      id: string;
      registrationType: string;
      agentName: string | null;
      scopes: string[];
      assertionHash: string;
      assertionExpiresAt: Date;
      claimTokenHash: string;
      claimExpiresAt: Date;
    };
    token: {
      tokenHash: string;
      tokenPrefix: string;
      scopes: string[];
      isPreClaim: boolean;
      expiresAt: Date;
    };
  }): Promise<void>;

  findRegistrationByAssertionHash(assertionHash: string): Promise<AgentRegistrationRecord | null>;
  findRegistrationByClaimTokenHash(claimTokenHash: string): Promise<AgentRegistrationRecord | null>;
  findRegistrationByClaimAttemptHash(
    claimAttemptTokenHash: string,
  ): Promise<AgentRegistrationRecord | null>;

  createAccessToken(input: {
    registrationId: string;
    tokenHash: string;
    tokenPrefix: string;
    scopes: string[];
    isPreClaim: boolean;
    expiresAt: Date;
  }): Promise<void>;

  setClaimAttempt(input: {
    registrationId: string;
    claimAttemptTokenHash: string;
    claimUserCodeHash: string;
    claimAttemptExpiresAt: Date;
    claimTargetEmail: string | null;
  }): Promise<void>;

  incrementClaimFailures(registrationId: string): Promise<number>;

  markRegistrationClaimed(input: {
    registrationId: string;
    clerkUserId: string;
    claimedAt: Date;
  }): Promise<boolean>;

  /**
   * Atomically redeem a claimed registration once: marks `claimRedeemedAt`, rotates the
   * `identity_assertion` hash/expiry, revokes pre-claim tokens, and inserts a post-claim token.
   * Returns false if already redeemed or revoked.
   */
  redeemClaimedRegistration(input: {
    registrationId: string;
    redeemedAt: Date;
    newAssertionHash: string;
    newAssertionExpiresAt: Date;
    newToken: {
      tokenHash: string;
      tokenPrefix: string;
      scopes: string[];
      expiresAt: Date;
    };
  }): Promise<boolean>;

  revokeByTokenHash(tokenHash: string, revokedAt: Date): Promise<boolean>;
  revokeRegistrationByAssertionHash(assertionHash: string, revokedAt: Date): Promise<boolean>;
}

export interface AgentAuthOptions {
  siteUrl: string;
  store: AgentAuthStore | null;
  /** Tighter rate limit for registration & claim initiation (e.g. 10/min per IP). */
  isWriteRateLimited?: (request: Request) => Promise<boolean>;
  /** General rate limit for token exchange & revocation (e.g. 60/min per IP). */
  isTokenRateLimited?: (request: Request) => Promise<boolean>;
  /** Clock override for deterministic tests. */
  now?: () => Date;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return toHex(new Uint8Array(digest));
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function generateOpaqueSecret(
  prefix: "ksa_" | "ksc_" | "kat_" | "ksm_",
  byteLen = 32,
): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return `${prefix}${toBase64Url(bytes)}`;
}

export function generateRegistrationId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return `reg_${toHex(bytes)}`;
}

/** Generate an unbiased 6-digit numeric claim code using rejection sampling. */
export function generateSixDigitCode(): string {
  const limit = Math.floor(0x1_0000_0000 / 1_000_000) * 1_000_000;
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    const value = buf[0] ?? 0;
    if (value < limit) {
      return String(value % 1_000_000).padStart(6, "0");
    }
  }
}

export function normalizeSixDigitCode(raw: string): string {
  return raw.replace(/[\s-]+/g, "").trim();
}

export async function hashClaimUserCode(registrationId: string, code: string): Promise<string> {
  return sha256Hex(`kesai-claim-code:${registrationId}:${normalizeSixDigitCode(code)}`);
}

function sanitizeAgentName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    out += code < 0x20 || code === 0x7f ? " " : raw[i];
  }
  const cleaned = out.replace(/\s+/g, " ").trim().slice(0, 80);
  return cleaned || null;
}

function sanitizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toLowerCase().slice(0, 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  return trimmed;
}

function normalizeSiteUrl(raw: string): string {
  return raw.replace(/\/+$/, "");
}

function jsonAuthResponse(body: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      pragma: "no-cache",
      ...CORS_AUTH_HEADERS,
      ...extraHeaders,
    },
  });
}

function oauthError(error: string, description: string, status = 400) {
  return jsonAuthResponse({ error, error_description: description }, status);
}

async function readBoundedText(request: Request): Promise<string | null> {
  const lengthHeader = request.headers.get("content-length");
  if (lengthHeader) {
    const parsed = Number.parseInt(lengthHeader, 10);
    if (Number.isFinite(parsed) && parsed > MAX_BODY_BYTES) return null;
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) return null;
  return text;
}

async function parseJsonBody(
  request: Request,
): Promise<Record<string, unknown> | null | "too_large"> {
  const text = await readBoundedText(request);
  if (text === null) return "too_large";
  if (!text.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function parseOAuthParams(
  request: Request,
): Promise<Record<string, string> | null | "too_large"> {
  const text = await readBoundedText(request);
  if (text === null) return "too_large";
  const contentType = (request.headers.get("content-type") ?? "")
    .split(";", 1)[0]
    ?.trim()
    .toLowerCase();
  if (contentType === "application/json") {
    if (!text.trim()) return {};
    try {
      const parsed: unknown = JSON.parse(text);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === "string") out[k] = v;
      }
      return out;
    } catch {
      return null;
    }
  }
  // Default per RFC 6749 / RFC 7009 / RFC 7523: application/x-www-form-urlencoded.
  const params = new URLSearchParams(text);
  const out: Record<string, string> = {};
  for (const [k, v] of params.entries()) out[k] = v;
  return out;
}

export const AGENT_AUTH_PATHS = new Set([
  "/api/agent/auth",
  "/api/agent/claim",
  "/oauth/token",
  "/oauth/revoke",
]);

/**
 * Handle Auth.md agent registration, claim ceremony initiation, OAuth token exchange, and
 * token revocation. Returns `null` for paths outside the agent-auth surface.
 */
export async function handleAgentAuth(
  request: Request,
  pathname: string,
  options: AgentAuthOptions,
): Promise<Response | null> {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  if (!AGENT_AUTH_PATHS.has(path)) return null;

  const method = request.method.toUpperCase();
  if (method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { ...CORS_AUTH_HEADERS } });
  }
  if (method !== "POST") {
    return jsonAuthResponse(
      { error: "method_not_allowed", error_description: "Use POST for this endpoint." },
      405,
      { allow: "POST, OPTIONS" },
    );
  }

  const isWritePath = path === "/api/agent/auth" || path === "/api/agent/claim";
  const rateCheck = isWritePath ? options.isWriteRateLimited : options.isTokenRateLimited;
  if (rateCheck && (await rateCheck(request))) {
    return jsonAuthResponse(
      {
        error: "slow_down",
        error_description: "Rate limit exceeded. Retry in 60 seconds.",
      },
      429,
      { "retry-after": "60" },
    );
  }

  if (!options.store) {
    return oauthError(
      "temporarily_unavailable",
      "Agent registration is unavailable on this deployment (no database configured).",
      503,
    );
  }

  const base = normalizeSiteUrl(options.siteUrl);
  const now = (options.now ?? (() => new Date()))();

  if (path === "/api/agent/auth") {
    const body = await parseJsonBody(request);
    if (body === "too_large") {
      return oauthError("invalid_request", "Request body too large.", 413);
    }
    if (body === null) {
      return oauthError("invalid_request", "Expected a JSON object body.");
    }
    const type = typeof body.type === "string" ? body.type.trim() : "anonymous";
    if (type !== "anonymous") {
      return oauthError(
        "unsupported_identity_type",
        `Identity type '${type}' is not supported. Use {"type":"anonymous"} or interactive Clerk OAuth 2.1.`,
        400,
      );
    }

    const agentName = sanitizeAgentName(body.agent_name ?? body.name);
    const registrationId = generateRegistrationId();
    const identityAssertion = generateOpaqueSecret("ksa_");
    const claimToken = generateOpaqueSecret("ksc_");
    const accessToken = generateOpaqueSecret("ksm_");

    const [assertionHash, claimTokenHash, tokenHash] = await Promise.all([
      sha256Hex(identityAssertion),
      sha256Hex(claimToken),
      sha256Hex(accessToken),
    ]);

    const assertionExpiresAt = new Date(now.getTime() + PRE_CLAIM_ASSERTION_TTL_SECONDS * 1000);
    const claimExpiresAt = new Date(now.getTime() + CLAIM_WINDOW_TTL_SECONDS * 1000);
    const tokenExpiresAt = new Date(now.getTime() + PRE_CLAIM_ACCESS_TTL_SECONDS * 1000);

    await options.store.createRegistrationWithToken({
      registration: {
        id: registrationId,
        registrationType: "anonymous",
        agentName,
        scopes: [...AGENT_DEFAULT_SCOPES],
        assertionHash,
        assertionExpiresAt,
        claimTokenHash,
        claimExpiresAt,
      },
      token: {
        tokenHash,
        tokenPrefix: accessToken.slice(0, 10),
        scopes: [...AGENT_DEFAULT_SCOPES],
        isPreClaim: true,
        expiresAt: tokenExpiresAt,
      },
    });

    return jsonAuthResponse({
      registration_id: registrationId,
      registration_type: "anonymous",
      identity_assertion: identityAssertion,
      assertion_expires: assertionExpiresAt.toISOString(),
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: PRE_CLAIM_ACCESS_TTL_SECONDS,
      scope: AGENT_DEFAULT_SCOPES.join(" "),
      pre_claim_scopes: [...AGENT_DEFAULT_SCOPES],
      claim_url: `${base}/api/agent/claim`,
      claim_token: claimToken,
      claim_token_expires: claimExpiresAt.toISOString(),
      post_claim_scopes: [...AGENT_DEFAULT_SCOPES],
    });
  }

  if (path === "/api/agent/claim") {
    const body = await parseJsonBody(request);
    if (body === "too_large") {
      return oauthError("invalid_request", "Request body too large.", 413);
    }
    if (body === null) {
      return oauthError("invalid_request", "Expected a JSON object body.");
    }
    const claimToken = typeof body.claim_token === "string" ? body.claim_token.trim() : "";
    if (!claimToken.startsWith("ksc_")) {
      return oauthError("invalid_request", "Missing or malformed claim_token.");
    }

    const emailRaw = body.email;
    let targetEmail: string | null = null;
    if (emailRaw !== undefined && emailRaw !== null && emailRaw !== "") {
      targetEmail = sanitizeEmail(emailRaw);
      if (!targetEmail) {
        return oauthError("invalid_request", "Invalid email format.");
      }
    }

    const claimTokenHash = await sha256Hex(claimToken);
    const reg = await options.store.findRegistrationByClaimTokenHash(claimTokenHash);
    if (!reg || reg.revokedAt) {
      return oauthError("invalid_grant", "Invalid or revoked claim token.");
    }
    if (reg.claimedAt) {
      return oauthError("already_claimed", "This registration has already been claimed.", 409);
    }
    if (!reg.claimExpiresAt || reg.claimExpiresAt.getTime() <= now.getTime()) {
      return oauthError(
        "claim_expired",
        "The outer claim window has expired. Register a new agent identity.",
        410,
      );
    }

    const userCode = generateSixDigitCode();
    const claimAttemptToken = generateOpaqueSecret("kat_", 24);
    const [claimAttemptTokenHash, claimUserCodeHash] = await Promise.all([
      sha256Hex(claimAttemptToken),
      hashClaimUserCode(reg.id, userCode),
    ]);
    const claimAttemptExpiresAt = new Date(now.getTime() + CLAIM_ATTEMPT_TTL_SECONDS * 1000);

    await options.store.setClaimAttempt({
      registrationId: reg.id,
      claimAttemptTokenHash,
      claimUserCodeHash,
      claimAttemptExpiresAt,
      claimTargetEmail: targetEmail,
    });

    return jsonAuthResponse({
      registration_id: reg.id,
      claim_attempt: {
        user_code: userCode,
        expires_in: CLAIM_ATTEMPT_TTL_SECONDS,
        verification_uri: `${base}/agent/claim?token=${encodeURIComponent(claimAttemptToken)}`,
        interval: CLAIM_POLL_INTERVAL_SECONDS,
      },
    });
  }

  if (path === "/oauth/token") {
    const params = await parseOAuthParams(request);
    if (params === "too_large") {
      return oauthError("invalid_request", "Request body too large.", 413);
    }
    if (params === null) {
      return oauthError("invalid_request", "Invalid request body.");
    }
    const grantType = params.grant_type?.trim() ?? "";

    if (grantType === GRANT_TYPE_JWT_BEARER) {
      const assertion = params.assertion?.trim() ?? "";
      if (!assertion.startsWith("ksa_")) {
        return oauthError("invalid_grant", "Missing or malformed identity assertion.");
      }
      const assertionHash = await sha256Hex(assertion);
      const reg = await options.store.findRegistrationByAssertionHash(assertionHash);
      if (!reg || reg.revokedAt) {
        return oauthError("invalid_grant", "Identity assertion is invalid or revoked.");
      }
      if (reg.assertionExpiresAt.getTime() <= now.getTime()) {
        return oauthError("invalid_grant", "Identity assertion has expired.");
      }

      const isPreClaim = !reg.claimedAt;
      const ttlSeconds = isPreClaim ? PRE_CLAIM_ACCESS_TTL_SECONDS : POST_CLAIM_ACCESS_TTL_SECONDS;
      const accessToken = generateOpaqueSecret("ksm_");
      const tokenHash = await sha256Hex(accessToken);
      const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
      const scopes = reg.scopes.length ? reg.scopes : [...AGENT_DEFAULT_SCOPES];

      await options.store.createAccessToken({
        registrationId: reg.id,
        tokenHash,
        tokenPrefix: accessToken.slice(0, 10),
        scopes,
        isPreClaim,
        expiresAt,
      });

      return jsonAuthResponse({
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: ttlSeconds,
        scope: scopes.join(" "),
      });
    }

    if (grantType === GRANT_TYPE_CLAIM) {
      const claimToken = params.claim_token?.trim() ?? "";
      if (!claimToken.startsWith("ksc_")) {
        return oauthError("invalid_grant", "Missing or malformed claim_token.");
      }
      const claimTokenHash = await sha256Hex(claimToken);
      const reg = await options.store.findRegistrationByClaimTokenHash(claimTokenHash);
      if (!reg || reg.revokedAt) {
        return oauthError("invalid_grant", "Invalid or revoked claim token.");
      }
      if (reg.claimRedeemedAt) {
        return oauthError("invalid_grant", "Claim token has already been redeemed.");
      }
      if (reg.claimedAt) {
        const newAssertion = generateOpaqueSecret("ksa_");
        const newAccessToken = generateOpaqueSecret("ksm_");
        const [newAssertionHash, newTokenHash] = await Promise.all([
          sha256Hex(newAssertion),
          sha256Hex(newAccessToken),
        ]);
        const newAssertionExpiresAt = new Date(
          now.getTime() + POST_CLAIM_ASSERTION_TTL_SECONDS * 1000,
        );
        const newTokenExpiresAt = new Date(now.getTime() + POST_CLAIM_ACCESS_TTL_SECONDS * 1000);
        const scopes = reg.scopes.length ? reg.scopes : [...AGENT_DEFAULT_SCOPES];

        const redeemed = await options.store.redeemClaimedRegistration({
          registrationId: reg.id,
          redeemedAt: now,
          newAssertionHash,
          newAssertionExpiresAt,
          newToken: {
            tokenHash: newTokenHash,
            tokenPrefix: newAccessToken.slice(0, 10),
            scopes,
            expiresAt: newTokenExpiresAt,
          },
        });
        if (!redeemed) {
          return oauthError("invalid_grant", "Claim token has already been redeemed.");
        }

        return jsonAuthResponse({
          access_token: newAccessToken,
          token_type: "Bearer",
          expires_in: POST_CLAIM_ACCESS_TTL_SECONDS,
          scope: scopes.join(" "),
          identity_assertion: newAssertion,
          assertion_expires: newAssertionExpiresAt.toISOString(),
        });
      }

      if (!reg.claimExpiresAt || reg.claimExpiresAt.getTime() <= now.getTime()) {
        return oauthError("expired_token", "Registration claim window has expired.");
      }
      if (reg.claimAttemptExpiresAt && reg.claimAttemptExpiresAt.getTime() <= now.getTime()) {
        return oauthError(
          "expired_token",
          "The verification code expired. Call POST /api/agent/claim to mint a fresh code.",
        );
      }
      return oauthError(
        "authorization_pending",
        "Waiting for the user to confirm the verification code.",
      );
    }

    return oauthError(
      "unsupported_grant_type",
      `Supported grant types: ${GRANT_TYPE_JWT_BEARER}, ${GRANT_TYPE_CLAIM}.`,
    );
  }

  // POST /oauth/revoke (RFC 7009)
  const params = await parseOAuthParams(request);
  if (params === "too_large") {
    return oauthError("invalid_request", "Request body too large.", 413);
  }
  if (params === null) {
    return oauthError("invalid_request", "Invalid request body.");
  }
  const token = params.token?.trim() ?? "";
  if (!token) {
    return oauthError("invalid_request", "Missing token parameter.");
  }

  const hash = await sha256Hex(token);
  if (token.startsWith("ksa_")) {
    await options.store.revokeRegistrationByAssertionHash(hash, now);
  } else {
    const revokedToken = await options.store.revokeByTokenHash(hash, now);
    if (!revokedToken) {
      await options.store.revokeRegistrationByAssertionHash(hash, now);
    }
  }
  // Per RFC 7009 §2.2, always respond 200 OK regardless of whether the token existed.
  return jsonAuthResponse({ revoked: true }, 200);
}
