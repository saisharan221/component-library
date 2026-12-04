import { describe, expect, it } from "bun:test";
import {
  type AgentAuthStore,
  type AgentRegistrationRecord,
  GRANT_TYPE_CLAIM,
  GRANT_TYPE_JWT_BEARER,
  handleAgentAuth,
  hashClaimUserCode,
  sha256Hex,
} from "./agent-auth.ts";

interface StoredToken {
  registrationId: string;
  tokenHash: string;
  tokenPrefix: string;
  scopes: string[];
  isPreClaim: boolean;
  expiresAt: Date;
  revokedAt: Date | null;
}

function createMemoryStore() {
  const registrations = new Map<string, AgentRegistrationRecord>();
  const tokens = new Map<string, StoredToken>();

  const store: AgentAuthStore = {
    async createRegistrationWithToken({ registration, token }) {
      registrations.set(registration.id, {
        ...registration,
        claimAttemptTokenHash: null,
        claimUserCodeHash: null,
        claimAttemptExpiresAt: null,
        claimAttemptFailures: 0,
        claimTargetEmail: null,
        claimedByClerkUserId: null,
        claimedAt: null,
        claimRedeemedAt: null,
        revokedAt: null,
      });
      tokens.set(token.tokenHash, {
        registrationId: registration.id,
        ...token,
        revokedAt: null,
      });
    },
    async findRegistrationByAssertionHash(hash) {
      for (const r of registrations.values()) if (r.assertionHash === hash) return { ...r };
      return null;
    },
    async findRegistrationByClaimTokenHash(hash) {
      for (const r of registrations.values()) if (r.claimTokenHash === hash) return { ...r };
      return null;
    },
    async findRegistrationByClaimAttemptHash(hash) {
      for (const r of registrations.values()) if (r.claimAttemptTokenHash === hash) return { ...r };
      return null;
    },
    async createAccessToken(input) {
      tokens.set(input.tokenHash, { ...input, revokedAt: null });
    },
    async setClaimAttempt(input) {
      const reg = registrations.get(input.registrationId);
      if (!reg) return;
      reg.claimAttemptTokenHash = input.claimAttemptTokenHash;
      reg.claimUserCodeHash = input.claimUserCodeHash;
      reg.claimAttemptExpiresAt = input.claimAttemptExpiresAt;
      reg.claimAttemptFailures = 0;
      reg.claimTargetEmail = input.claimTargetEmail;
    },
    async incrementClaimFailures(registrationId) {
      const reg = registrations.get(registrationId);
      if (!reg) return 99;
      reg.claimAttemptFailures += 1;
      return reg.claimAttemptFailures;
    },
    async markRegistrationClaimed({ registrationId, clerkUserId, claimedAt }) {
      const reg = registrations.get(registrationId);
      if (!reg || reg.claimedAt || reg.revokedAt) return false;
      reg.claimedByClerkUserId = clerkUserId;
      reg.claimedAt = claimedAt;
      reg.claimAttemptTokenHash = null;
      reg.claimUserCodeHash = null;
      reg.claimAttemptExpiresAt = null;
      for (const t of tokens.values()) {
        if (t.registrationId === registrationId && t.isPreClaim && !t.revokedAt) {
          t.revokedAt = claimedAt;
        }
      }
      return true;
    },
    async redeemClaimedRegistration({
      registrationId,
      redeemedAt,
      newAssertionHash,
      newAssertionExpiresAt,
      newToken,
    }) {
      const reg = registrations.get(registrationId);
      if (!reg || reg.claimRedeemedAt || reg.revokedAt) return false;
      reg.claimRedeemedAt = redeemedAt;
      reg.assertionHash = newAssertionHash;
      reg.assertionExpiresAt = newAssertionExpiresAt;
      for (const t of tokens.values()) {
        if (t.registrationId === registrationId && t.isPreClaim && !t.revokedAt) {
          t.revokedAt = redeemedAt;
        }
      }
      tokens.set(newToken.tokenHash, {
        registrationId,
        ...newToken,
        isPreClaim: false,
        revokedAt: null,
      });
      return true;
    },
    async revokeByTokenHash(hash, revokedAt) {
      const tok = tokens.get(hash);
      if (!tok || tok.revokedAt) return false;
      tok.revokedAt = revokedAt;
      return true;
    },
    async revokeRegistrationByAssertionHash(hash, revokedAt) {
      for (const reg of registrations.values()) {
        if (reg.assertionHash === hash && !reg.revokedAt) {
          reg.revokedAt = revokedAt;
          for (const t of tokens.values()) {
            if (t.registrationId === reg.id && !t.revokedAt) t.revokedAt = revokedAt;
          }
          return true;
        }
      }
      return false;
    },
  };

  return { store, registrations, tokens };
}

describe("Auth.md autonomous agent registration & OAuth endpoints", () => {
  const SITE_URL = "https://kesai.dev";

  it("registers an anonymous agent, exchanges assertion at /oauth/token, and revokes at /oauth/revoke", async () => {
    const { store, tokens } = createMemoryStore();
    const baseTime = new Date("2026-12-04T12:00:00.000Z");

    const regRes = await handleAgentAuth(
      new Request(`${SITE_URL}/api/agent/auth`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "anonymous", agent_name: "Claude Researcher" }),
      }),
      "/api/agent/auth",
      { siteUrl: SITE_URL, store, now: () => baseTime },
    );
    expect(regRes?.status).toBe(200);
    expect(regRes?.headers.get("cache-control")).toBe("no-store");
    const reg = (await regRes?.json()) as {
      registration_id: string;
      registration_type: string;
      identity_assertion: string;
      access_token: string;
      token_type: string;
      scope: string;
      claim_url: string;
      claim_token: string;
      pre_claim_scopes: string[];
    };
    expect(reg.registration_id).toMatch(/^reg_[a-f0-9]{24}$/);
    expect(reg.registration_type).toBe("anonymous");
    expect(reg.identity_assertion).toMatch(/^ksa_/);
    expect(reg.access_token).toMatch(/^ksm_/);
    expect(reg.claim_token).toMatch(/^ksc_/);
    expect(reg.token_type).toBe("Bearer");
    expect(reg.scope).toBe("mcp:read");
    expect(reg.claim_url).toBe("https://kesai.dev/api/agent/claim");

    // Exchange assertion for a fresh access token via RFC 7523 jwt-bearer grant.
    const tokRes = await handleAgentAuth(
      new Request(`${SITE_URL}/oauth/token`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: GRANT_TYPE_JWT_BEARER,
          assertion: reg.identity_assertion,
          resource: "https://mcp.kesai.dev/mcp",
        }),
      }),
      "/oauth/token",
      { siteUrl: SITE_URL, store, now: () => baseTime },
    );
    expect(tokRes?.status).toBe(200);
    const tok = (await tokRes?.json()) as {
      access_token: string;
      token_type: string;
      scope: string;
    };
    expect(tok.access_token).toMatch(/^ksm_/);
    expect(tok.access_token).not.toBe(reg.access_token);
    expect(tok.token_type).toBe("Bearer");
    expect(tok.scope).toBe("mcp:read");

    // Revoke single access token (RFC 7009).
    const revOne = await handleAgentAuth(
      new Request(`${SITE_URL}/oauth/revoke`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: tok.access_token }),
      }),
      "/oauth/revoke",
      { siteUrl: SITE_URL, store, now: () => baseTime },
    );
    expect(revOne?.status).toBe(200);
    expect(tokens.get(await sha256Hex(tok.access_token))?.revokedAt).toBeTruthy();
    expect(tokens.get(await sha256Hex(reg.access_token))?.revokedAt).toBeNull();

    // Revoking the identity assertion tears down the whole registration and remaining tokens.
    const revAll = await handleAgentAuth(
      new Request(`${SITE_URL}/oauth/revoke`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: reg.identity_assertion }),
      }),
      "/oauth/revoke",
      { siteUrl: SITE_URL, store, now: () => baseTime },
    );
    expect(revAll?.status).toBe(200);
    expect(tokens.get(await sha256Hex(reg.access_token))?.revokedAt).toBeTruthy();

    // Subsequent assertion exchange fails with invalid_grant.
    const afterRevoke = await handleAgentAuth(
      new Request(`${SITE_URL}/oauth/token`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: GRANT_TYPE_JWT_BEARER,
          assertion: reg.identity_assertion,
        }),
      }),
      "/oauth/token",
      { siteUrl: SITE_URL, store, now: () => baseTime },
    );
    expect(afterRevoke?.status).toBe(400);
    expect(((await afterRevoke?.json()) as { error?: string } | undefined)?.error).toBe(
      "invalid_grant",
    );
  });

  it("supports the full claim ceremony: initiate -> authorization_pending -> confirm -> one-time redeem", async () => {
    const { store, registrations, tokens } = createMemoryStore();
    let now = new Date("2026-12-04T12:00:00.000Z");

    const regRes = await handleAgentAuth(
      new Request(`${SITE_URL}/api/agent/auth`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "anonymous" }),
      }),
      "/api/agent/auth",
      { siteUrl: SITE_URL, store, now: () => now },
    );
    const reg = (await regRes?.json()) as {
      registration_id: string;
      access_token: string;
      claim_token: string;
      identity_assertion: string;
    };

    const claimInitRes = await handleAgentAuth(
      new Request(`${SITE_URL}/api/agent/claim`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ claim_token: reg.claim_token, email: "user@example.com" }),
      }),
      "/api/agent/claim",
      { siteUrl: SITE_URL, store, now: () => now },
    );
    expect(claimInitRes?.status).toBe(200);
    const claimInit = (await claimInitRes?.json()) as {
      registration_id: string;
      claim_attempt: {
        user_code: string;
        expires_in: number;
        verification_uri: string;
        interval: number;
      };
    };
    expect(claimInit.claim_attempt.user_code).toMatch(/^\d{6}$/);
    expect(claimInit.claim_attempt.verification_uri).toStartWith(
      "https://kesai.dev/agent/claim?token=kat_",
    );

    // Verify stored user_code hash matches.
    const storedReg = registrations.get(reg.registration_id);
    expect(storedReg?.claimUserCodeHash).toBe(
      await hashClaimUserCode(reg.registration_id, claimInit.claim_attempt.user_code),
    );

    // Polling before human confirms returns authorization_pending.
    const pendingRes = await handleAgentAuth(
      new Request(`${SITE_URL}/oauth/token`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: GRANT_TYPE_CLAIM,
          claim_token: reg.claim_token,
        }),
      }),
      "/oauth/token",
      { siteUrl: SITE_URL, store, now: () => now },
    );
    expect(pendingRes?.status).toBe(400);
    expect(((await pendingRes?.json()) as { error?: string } | undefined)?.error).toBe(
      "authorization_pending",
    );

    // Human completes claim ceremony.
    await store.markRegistrationClaimed({
      registrationId: reg.registration_id,
      clerkUserId: "user_123",
      claimedAt: now,
    });

    // Next poll succeeds, rotates identity_assertion, revokes pre-claim token, and returns post-claim token.
    const redeemedRes = await handleAgentAuth(
      new Request(`${SITE_URL}/oauth/token`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: GRANT_TYPE_CLAIM,
          claim_token: reg.claim_token,
        }),
      }),
      "/oauth/token",
      { siteUrl: SITE_URL, store, now: () => now },
    );
    expect(redeemedRes?.status).toBe(200);
    const redeemed = (await redeemedRes?.json()) as {
      access_token: string;
      identity_assertion: string;
      expires_in: number;
    };
    expect(redeemed.access_token).toMatch(/^ksm_/);
    expect(redeemed.identity_assertion).toMatch(/^ksa_/);
    expect(redeemed.identity_assertion).not.toBe(reg.identity_assertion);
    expect(redeemed.expires_in).toBe(7 * 24 * 60 * 60);
    expect(tokens.get(await sha256Hex(reg.access_token))?.revokedAt).toBeTruthy();

    // Replaying claim_token fails (one-time redemption).
    const replayRes = await handleAgentAuth(
      new Request(`${SITE_URL}/oauth/token`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: GRANT_TYPE_CLAIM,
          claim_token: reg.claim_token,
        }),
      }),
      "/oauth/token",
      { siteUrl: SITE_URL, store, now: () => now },
    );
    expect(replayRes?.status).toBe(400);
    expect(((await replayRes?.json()) as { error?: string } | undefined)?.error).toBe(
      "invalid_grant",
    );

    // Old assertion no longer exchanges; rotated post-claim assertion does.
    now = new Date("2026-12-05T12:00:00.000Z");
    const newExchange = await handleAgentAuth(
      new Request(`${SITE_URL}/oauth/token`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: GRANT_TYPE_JWT_BEARER,
          assertion: redeemed.identity_assertion,
        }),
      }),
      "/oauth/token",
      { siteUrl: SITE_URL, store, now: () => now },
    );
    expect(newExchange?.status).toBe(200);
  });

  it("enforces rate limits, HTTP method checks, and unsupported identity types", async () => {
    const { store } = createMemoryStore();

    const opt = await handleAgentAuth(
      new Request(`${SITE_URL}/api/agent/auth`, { method: "OPTIONS" }),
      "/api/agent/auth",
      { siteUrl: SITE_URL, store },
    );
    expect(opt?.status).toBe(204);

    const getRes = await handleAgentAuth(
      new Request(`${SITE_URL}/api/agent/auth`, { method: "GET" }),
      "/api/agent/auth",
      { siteUrl: SITE_URL, store },
    );
    expect(getRes?.status).toBe(405);

    const limited = await handleAgentAuth(
      new Request(`${SITE_URL}/api/agent/auth`, { method: "POST", body: "{}" }),
      "/api/agent/auth",
      { siteUrl: SITE_URL, store, isWriteRateLimited: async () => true },
    );
    expect(limited?.status).toBe(429);

    const badType = await handleAgentAuth(
      new Request(`${SITE_URL}/api/agent/auth`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "identity_assertion" }),
      }),
      "/api/agent/auth",
      { siteUrl: SITE_URL, store },
    );
    expect(badType?.status).toBe(400);
    expect(((await badType?.json()) as { error?: string } | undefined)?.error).toBe(
      "unsupported_identity_type",
    );
  });
});
