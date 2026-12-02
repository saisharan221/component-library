// Library submissions, claims and opt-outs. Server-only; see `submissions.functions.ts`.
import { env as cfEnv } from "cloudflare:workers";
import { submissions } from "@cc/db";
import { getRequest, setResponseHeader, setResponseStatus } from "@tanstack/react-start/server";
import type { z } from "zod";
import { currentUserId } from "./auth.server.ts";
import { isDbConfigured, withDb } from "./db.server.ts";
import { RATE_LIMIT_WINDOW_SECONDS, rateLimitExceeded } from "./rate-limit.ts";
import type { submissionInput } from "./schemas.ts";

export type SubmissionResult = { ok: true; id: string } | { ok: false; error: string };

export async function createSubmission(
  input: z.output<typeof submissionInput>,
): Promise<SubmissionResult> {
  // 10 submissions / 60s per IP, checked before the insert. Missing binding = local dev.
  if (await rateLimitExceeded(cfEnv.SUBMIT_RATE_LIMITER, getRequest())) {
    setResponseStatus(429);
    setResponseHeader("Retry-After", String(RATE_LIMIT_WINDOW_SECONDS));
    setResponseHeader("cache-control", "no-store");
    return { ok: false, error: "Too many submissions. Retry in 60 seconds." };
  }
  if (!isDbConfigured()) {
    return {
      ok: false,
      error: "Submissions aren't being accepted on this deployment yet (no database configured).",
    };
  }
  try {
    const userId = await currentUserId();
    const rows = await withDb((db) =>
      db
        .insert(submissions)
        .values({
          kind: input.kind,
          repoUrl: input.repoUrl,
          librarySlug: input.librarySlug ?? null,
          notes: input.notes ?? null,
          clerkUserId: userId,
        })
        .returning({ id: submissions.id }),
    );
    const id = rows?.[0]?.id;
    if (!id) return { ok: false, error: "Couldn't record the submission. Try again." };
    return { ok: true, id };
  } catch (error) {
    console.error("[submissions] insert failed", error);
    return { ok: false, error: "Couldn't record the submission. Try again." };
  }
}
