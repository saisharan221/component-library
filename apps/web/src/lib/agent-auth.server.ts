/**
 * Postgres-backed `AgentAuthStore` and claim-ceremony server helpers for `kesai-web`.
 * Server-only; client routes call `agent-auth.functions.ts`.
 */
import { env as cfEnv } from "cloudflare:workers";
import { agentRegistrations, agentTokens, and, eq, isNull, sql } from "@cc/db";
import { getRequest, setResponseHeader, setResponseStatus } from "@tanstack/react-start/server";
import {
  type AgentAuthStore,
  type AgentRegistrationRecord,
  constantTimeEqual,
  hashClaimUserCode,
  MAX_CLAIM_CODE_FAILURES,
  normalizeSixDigitCode,
  sha256Hex,
} from "./agent-auth.ts";
import { currentUserId } from "./auth.server.ts";
import { isDbConfigured, withDb } from "./db.server.ts";
import { RATE_LIMIT_WINDOW_SECONDS, rateLimitExceeded } from "./rate-limit.ts";

function toRecord(row: typeof agentRegistrations.$inferSelect): AgentRegistrationRecord {
  return {
    id: row.id,
    registrationType: row.registrationType,
    agentName: row.agentName,
    scopes: row.scopes,
    assertionHash: row.assertionHash,
    assertionExpiresAt: row.assertionExpiresAt,
    claimTokenHash: row.claimTokenHash,
    claimExpiresAt: row.claimExpiresAt,
    claimAttemptTokenHash: row.claimAttemptTokenHash,
    claimUserCodeHash: row.claimUserCodeHash,
    claimAttemptExpiresAt: row.claimAttemptExpiresAt,
    claimAttemptFailures: row.claimAttemptFailures,
    claimTargetEmail: row.claimTargetEmail,
    claimedByClerkUserId: row.claimedByClerkUserId,
    claimedAt: row.claimedAt,
    claimRedeemedAt: row.claimRedeemedAt,
    revokedAt: row.revokedAt,
  };
}

export function createDbAgentAuthStore(): AgentAuthStore | null {
  if (!isDbConfigured()) return null;
  return {
    async createRegistrationWithToken({ registration, token }) {
      const done = await withDb(async (db) => {
        await db.transaction(async (tx) => {
          await tx.insert(agentRegistrations).values({
            id: registration.id,
            registrationType: registration.registrationType,
            agentName: registration.agentName,
            scopes: registration.scopes,
            assertionHash: registration.assertionHash,
            assertionExpiresAt: registration.assertionExpiresAt,
            claimTokenHash: registration.claimTokenHash,
            claimExpiresAt: registration.claimExpiresAt,
          });
          await tx.insert(agentTokens).values({
            registrationId: registration.id,
            tokenHash: token.tokenHash,
            tokenPrefix: token.tokenPrefix,
            scopes: token.scopes,
            isPreClaim: token.isPreClaim,
            expiresAt: token.expiresAt,
          });
        });
        return true;
      });
      if (!done) throw new Error("Database unavailable");
    },

    async findRegistrationByAssertionHash(assertionHash) {
      const row = await withDb(async (db) => {
        const [found] = await db
          .select()
          .from(agentRegistrations)
          .where(eq(agentRegistrations.assertionHash, assertionHash))
          .limit(1);
        return found ? toRecord(found) : null;
      });
      return row ?? null;
    },

    async findRegistrationByClaimTokenHash(claimTokenHash) {
      const row = await withDb(async (db) => {
        const [found] = await db
          .select()
          .from(agentRegistrations)
          .where(eq(agentRegistrations.claimTokenHash, claimTokenHash))
          .limit(1);
        return found ? toRecord(found) : null;
      });
      return row ?? null;
    },

    async findRegistrationByClaimAttemptHash(claimAttemptTokenHash) {
      const row = await withDb(async (db) => {
        const [found] = await db
          .select()
          .from(agentRegistrations)
          .where(eq(agentRegistrations.claimAttemptTokenHash, claimAttemptTokenHash))
          .limit(1);
        return found ? toRecord(found) : null;
      });
      return row ?? null;
    },

    async createAccessToken(input) {
      const done = await withDb(async (db) => {
        await db.insert(agentTokens).values({
          registrationId: input.registrationId,
          tokenHash: input.tokenHash,
          tokenPrefix: input.tokenPrefix,
          scopes: input.scopes,
          isPreClaim: input.isPreClaim,
          expiresAt: input.expiresAt,
        });
        return true;
      });
      if (!done) throw new Error("Database unavailable");
    },

    async setClaimAttempt(input) {
      const done = await withDb(async (db) => {
        await db
          .update(agentRegistrations)
          .set({
            claimAttemptTokenHash: input.claimAttemptTokenHash,
            claimUserCodeHash: input.claimUserCodeHash,
            claimAttemptExpiresAt: input.claimAttemptExpiresAt,
            claimAttemptFailures: 0,
            claimTargetEmail: input.claimTargetEmail,
            updatedAt: new Date(),
          })
          .where(eq(agentRegistrations.id, input.registrationId));
        return true;
      });
      if (!done) throw new Error("Database unavailable");
    },

    async incrementClaimFailures(registrationId) {
      const count = await withDb(async (db) => {
        const [updated] = await db
          .update(agentRegistrations)
          .set({
            claimAttemptFailures: sql`${agentRegistrations.claimAttemptFailures} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(agentRegistrations.id, registrationId))
          .returning({ failures: agentRegistrations.claimAttemptFailures });
        return updated?.failures ?? MAX_CLAIM_CODE_FAILURES;
      });
      return count ?? MAX_CLAIM_CODE_FAILURES;
    },

    async markRegistrationClaimed({ registrationId, clerkUserId, claimedAt }) {
      const ok = await withDb(async (db) =>
        db.transaction(async (tx) => {
          const [updated] = await tx
            .update(agentRegistrations)
            .set({
              claimedByClerkUserId: clerkUserId,
              claimedAt,
              claimAttemptTokenHash: null,
              claimUserCodeHash: null,
              claimAttemptExpiresAt: null,
              updatedAt: claimedAt,
            })
            .where(
              and(
                eq(agentRegistrations.id, registrationId),
                isNull(agentRegistrations.claimedAt),
                isNull(agentRegistrations.revokedAt),
              ),
            )
            .returning({ id: agentRegistrations.id });
          if (!updated) return false;
          // Revoke pre-claim tokens immediately per Auth.md spec so the agent transitions cleanly.
          await tx
            .update(agentTokens)
            .set({ revokedAt: claimedAt })
            .where(
              and(
                eq(agentTokens.registrationId, registrationId),
                eq(agentTokens.isPreClaim, true),
                isNull(agentTokens.revokedAt),
              ),
            );
          return true;
        }),
      );
      return ok === true;
    },

    async redeemClaimedRegistration({
      registrationId,
      redeemedAt,
      newAssertionHash,
      newAssertionExpiresAt,
      newToken,
    }) {
      const ok = await withDb(async (db) =>
        db.transaction(async (tx) => {
          const [updated] = await tx
            .update(agentRegistrations)
            .set({
              claimRedeemedAt: redeemedAt,
              assertionHash: newAssertionHash,
              assertionExpiresAt: newAssertionExpiresAt,
              updatedAt: redeemedAt,
            })
            .where(
              and(
                eq(agentRegistrations.id, registrationId),
                isNull(agentRegistrations.claimRedeemedAt),
                isNull(agentRegistrations.revokedAt),
              ),
            )
            .returning({ id: agentRegistrations.id });
          if (!updated) return false;
          await tx
            .update(agentTokens)
            .set({ revokedAt: redeemedAt })
            .where(
              and(
                eq(agentTokens.registrationId, registrationId),
                eq(agentTokens.isPreClaim, true),
                isNull(agentTokens.revokedAt),
              ),
            );
          await tx.insert(agentTokens).values({
            registrationId,
            tokenHash: newToken.tokenHash,
            tokenPrefix: newToken.tokenPrefix,
            scopes: newToken.scopes,
            isPreClaim: false,
            expiresAt: newToken.expiresAt,
          });
          return true;
        }),
      );
      return ok === true;
    },

    async revokeByTokenHash(tokenHash, revokedAt) {
      const hit = await withDb(async (db) => {
        const [updated] = await db
          .update(agentTokens)
          .set({ revokedAt })
          .where(and(eq(agentTokens.tokenHash, tokenHash), isNull(agentTokens.revokedAt)))
          .returning({ id: agentTokens.id });
        return Boolean(updated);
      });
      return hit === true;
    },

    async revokeRegistrationByAssertionHash(assertionHash, revokedAt) {
      const hit = await withDb(async (db) =>
        db.transaction(async (tx) => {
          const [reg] = await tx
            .update(agentRegistrations)
            .set({ revokedAt, updatedAt: revokedAt })
            .where(
              and(
                eq(agentRegistrations.assertionHash, assertionHash),
                isNull(agentRegistrations.revokedAt),
              ),
            )
            .returning({ id: agentRegistrations.id });
          if (!reg) return false;
          await tx
            .update(agentTokens)
            .set({ revokedAt })
            .where(and(eq(agentTokens.registrationId, reg.id), isNull(agentTokens.revokedAt)));
          return true;
        }),
      );
      return hit === true;
    },
  };
}

export type ClaimStatusResult =
  | {
      status: "ready";
      registrationId: string;
      agentName: string | null;
      scopes: string[];
      expiresAt: string;
      signedIn: boolean;
    }
  | { status: "claimed"; registrationId: string; agentName: string | null }
  | { status: "expired" | "invalid" | "unavailable" };

export async function getAgentClaimStatus(attemptToken: string): Promise<ClaimStatusResult> {
  const store = createDbAgentAuthStore();
  if (!store) return { status: "unavailable" };
  const trimmed = attemptToken.trim();
  if (!trimmed.startsWith("kat_")) return { status: "invalid" };

  const hash = await sha256Hex(trimmed);
  const reg = await store.findRegistrationByClaimAttemptHash(hash);
  if (!reg || reg.revokedAt) return { status: "invalid" };
  if (reg.claimedAt) {
    return { status: "claimed", registrationId: reg.id, agentName: reg.agentName };
  }
  const now = Date.now();
  if (
    !reg.claimAttemptExpiresAt ||
    reg.claimAttemptExpiresAt.getTime() <= now ||
    reg.claimAttemptFailures >= MAX_CLAIM_CODE_FAILURES
  ) {
    return { status: "expired" };
  }
  const userId = await currentUserId();
  return {
    status: "ready",
    registrationId: reg.id,
    agentName: reg.agentName,
    scopes: reg.scopes,
    expiresAt: reg.claimAttemptExpiresAt.toISOString(),
    signedIn: Boolean(userId),
  };
}

export type ConfirmClaimResult =
  | { ok: true; registrationId: string; agentName: string | null }
  | { ok: false; error: string };

export async function confirmAgentClaim(input: {
  attemptToken: string;
  userCode: string;
}): Promise<ConfirmClaimResult> {
  if (await rateLimitExceeded(cfEnv.SUBMIT_RATE_LIMITER, getRequest())) {
    setResponseStatus(429);
    setResponseHeader("Retry-After", String(RATE_LIMIT_WINDOW_SECONDS));
    setResponseHeader("cache-control", "no-store");
    return { ok: false, error: "Too many verification attempts. Retry in 60 seconds." };
  }

  const userId = await currentUserId();
  if (!userId) {
    return { ok: false, error: "Sign in to Kesai before confirming this agent." };
  }

  const store = createDbAgentAuthStore();
  if (!store) {
    return { ok: false, error: "Agent claiming is unavailable (database not configured)." };
  }

  const trimmedToken = input.attemptToken.trim();
  const normalizedCode = normalizeSixDigitCode(input.userCode);
  if (!trimmedToken.startsWith("kat_") || !/^\d{6}$/.test(normalizedCode)) {
    return { ok: false, error: "Enter the 6-digit verification code from your agent." };
  }

  const hash = await sha256Hex(trimmedToken);
  const reg = await store.findRegistrationByClaimAttemptHash(hash);
  if (!reg || reg.revokedAt || !reg.claimUserCodeHash || !reg.claimAttemptExpiresAt) {
    return { ok: false, error: "This claim link is invalid or has already been used." };
  }
  if (reg.claimedAt) {
    return { ok: false, error: "This agent registration has already been claimed." };
  }
  if (reg.claimAttemptExpiresAt.getTime() <= Date.now()) {
    return {
      ok: false,
      error: "This verification code has expired. Ask your agent to request a fresh code.",
    };
  }
  if (reg.claimAttemptFailures >= MAX_CLAIM_CODE_FAILURES) {
    return {
      ok: false,
      error: "Too many incorrect codes. Ask your agent to request a fresh verification code.",
    };
  }

  const expectedHash = await hashClaimUserCode(reg.id, normalizedCode);
  if (!constantTimeEqual(expectedHash, reg.claimUserCodeHash)) {
    const failures = await store.incrementClaimFailures(reg.id);
    const remaining = Math.max(0, MAX_CLAIM_CODE_FAILURES - failures);
    return {
      ok: false,
      error:
        remaining > 0
          ? `Incorrect code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
          : "Too many incorrect codes. Ask your agent to request a fresh verification code.",
    };
  }

  const claimed = await store.markRegistrationClaimed({
    registrationId: reg.id,
    clerkUserId: userId,
    claimedAt: new Date(),
  });
  if (!claimed) {
    return { ok: false, error: "This agent registration could not be claimed." };
  }

  return { ok: true, registrationId: reg.id, agentName: reg.agentName };
}
