import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.ts";

export interface CreateDbOptions {
  /** Maximum connections per client instance (keep small for per-request Workers usage). */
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
    max: options.max ?? 5,
    fetch_types: false,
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
