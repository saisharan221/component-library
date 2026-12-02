import { env as cfEnv } from "cloudflare:workers";
import { type CreateDbOptions, type Database, withDbClient } from "@cc/db";
import { serverEnv } from "./env.server.ts";

function resolveConnectionString(): string | null {
  return cfEnv?.HYPERDRIVE?.connectionString ?? serverEnv().DATABASE_URL ?? null;
}

export function isDbConfigured(): boolean {
  return resolveConnectionString() !== null;
}

/**
 * Run a database query with a request-scoped Drizzle client (preferring Cloudflare Hyperdrive
 * when bound, falling back to `DATABASE_URL`). Connections are always closed before the Worker
 * request completes so sockets never leak across isolate invocations.
 *
 * Returns `null` when no database connection is configured.
 */
export async function withDb<T>(
  fn: (db: Database) => Promise<T>,
  options?: CreateDbOptions,
): Promise<T | null> {
  const connectionString = resolveConnectionString();
  if (!connectionString) return null;
  // One socket per request. Hyperdrive (and Supavisor) already pool; a per-request pool of 5
  // multiplies into EMAXCONNSESSION against the session pooler's 15 slots.
  return withDbClient(connectionString, fn, { max: 1, ...options });
}
