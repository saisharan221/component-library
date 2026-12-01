import { getServerEnv, type ServerEnv } from "@cc/config";

export type ClerkStatus = "enabled" | "disabled" | "partial";

/**
 * Server-side env. On Cloudflare Workers with `nodejs_compat` (compat date >= 2025-04-01),
 * `process.env` is populated from wrangler vars/secrets; locally it comes from `.dev.vars`/`.env`.
 */
export function serverEnv(): ServerEnv {
  return getServerEnv();
}

/**
 * Single server-side source of truth for Clerk status, shared by middleware, root loader, and
 * `/api/health` so client `<ClerkProvider>` and server `clerkMiddleware()` never disagree.
 */
export function getClerkStatus(env: ServerEnv = serverEnv()): ClerkStatus {
  const hasSecret = Boolean(env.CLERK_SECRET_KEY);
  const hasPublishable = Boolean(env.VITE_CLERK_PUBLISHABLE_KEY);
  if (hasSecret && hasPublishable) return "enabled";
  if (!hasSecret && !hasPublishable) return "disabled";
  return "partial";
}

export function isClerkConfigured(env: ServerEnv = serverEnv()): boolean {
  return getClerkStatus(env) === "enabled";
}

/** Returns the Clerk publishable key only when both server and client keys are present. */
export function getClerkPublishableKey(env: ServerEnv = serverEnv()): string | null {
  return getClerkStatus(env) === "enabled" ? (env.VITE_CLERK_PUBLISHABLE_KEY ?? null) : null;
}
