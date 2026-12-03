import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

export const MIGRATIONS_FOLDER = fileURLToPath(new URL("../drizzle", import.meta.url));

/**
 * Apply pending Drizzle SQL migrations from `packages/db/drizzle`.
 * Uses `max: 1` and `prepare: false` so it works cleanly on both the Supabase direct/session
 * connection (port 5432, recommended via `DIRECT_DATABASE_URL`) and pooled connections.
 */
export async function runMigrations(
  connectionString: string,
  migrationsFolder = MIGRATIONS_FOLDER,
) {
  const sql = postgres(connectionString, {
    max: 1,
    prepare: false,
    connect_timeout: 15,
    // Suppress benign NOTICE messages (e.g. `relation "..." already exists, skipping` on baseline).
    onnotice: () => {},
  });
  try {
    const db = drizzle(sql);
    await migrate(db, { migrationsFolder });
  } finally {
    await sql.end({ timeout: 5 });
  }
}

if (import.meta.main) {
  const url = process.env.DIRECT_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim();
  if (!url) {
    console.error("Missing DIRECT_DATABASE_URL (or DATABASE_URL).");
    process.exit(1);
  }
  await runMigrations(url);
  console.log(`Migrations applied cleanly from ${MIGRATIONS_FOLDER}`);
}
