import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.ts";

export interface CreateDbOptions {
  /**
   * Maximum connections for this client. Defaults to 1. Workers open a client per request and
   * Hyperdrive already pools, so a higher `max` multiplies origin sessions.
   */
  max?: number;
}

/**
 * Open a scoped Drizzle client with an explicit `close()` handle.
 *
 * `prepare: false` is required for the Supabase Supavisor transaction pooler
 * (port 6543) and Cloudflare Hyperdrive, which don't support prepared statements
 * across pooled connections.
 */
export function openDb(connectionString: string, options: CreateDbOptions = {}) {
  const sql = postgres(connectionString, {
    prepare: false,
    max: options.max ?? 1,
    fetch_types: false,
    // Fail a stuck handshake instead of holding a Worker invocation open. No query retry:
    // callers surface the error, and a retry on a non-idempotent insert would duplicate a row.
    connect_timeout: 10,
    idle_timeout: 20,
  });
  const db = drizzle(sql, { schema });
  return {
    db,
    close: () => sql.end({ timeout: 5 }),
  };
}

/**
 * Run a database unit of work with a request-scoped client and guarantee socket cleanup.
 * Preferred in Cloudflare Workers so connections never outlive a request invocation.
 */
export async function withDbClient<T>(
  connectionString: string,
  fn: (db: Database) => Promise<T>,
  options?: CreateDbOptions,
): Promise<T> {
  const { db, close } = openDb(connectionString, options);
  try {
    return await fn(db);
  } finally {
    await close();
  }
}

export type Database = ReturnType<typeof openDb>["db"];
