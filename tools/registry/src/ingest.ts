/**
 * Registry ingest (stub).
 *
 * Planned pipeline (ported from PR #1 in a follow-up):
 *   1. Load the curated library list + discovered shadcn-compatible registries.
 *   2. Fetch each registry index / npm manifest / GitHub metadata (stars, pushedAt, licence).
 *   3. Normalise into `NewLibrary` / `NewItem` rows and classify licences (`LicenceClass`).
 *   4. Upsert into Postgres via `withDbClient(DIRECT_DATABASE_URL, ...)` from `@cc/db`
 *      (`insert(...).onConflictDoUpdate(...)`), then recompute `rankingScore` and `itemCount`.
 *
 * Run with: `bun run registry:ingest`
 */
import { getServerEnv } from "@cc/config";

const env = getServerEnv();
const target = env.DIRECT_DATABASE_URL ?? env.DATABASE_URL;

console.log(
  `[registry] ingest is not implemented yet (database ${target ? "configured" : "not configured"}).`,
);
