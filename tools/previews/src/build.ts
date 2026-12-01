/**
 * Preview builder (stub).
 *
 * Planned pipeline (ported from PR #1 in a follow-up):
 *   1. For each previewable item, scaffold an isolated Vite + React sandbox under `.work/`
 *      and install the item via its adapter (shadcn registry, npm, raw HTML/CSS, source).
 *   2. Build a static preview bundle, measure gzip size, and capture light/dark/phone
 *      thumbnails + card images with Playwright.
 *   3. Upload bundles and images to Cloudflare R2 (`R2_BUCKET_NAME`, S3-compatible API),
 *      served from `PREVIEW_ORIGIN`.
 *   4. Upsert `previews` and `compare_sets` rows into Postgres via `@cc/db`.
 *
 * Run with: `bun run previews:build`
 */
import { getServerEnv } from "@cc/config";

const env = getServerEnv();
const r2Ready = Boolean(env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY);

console.log(
  `[previews] build is not implemented yet (R2 ${r2Ready ? "configured" : "not configured"}, bucket "${env.R2_BUCKET_NAME}").`,
);
