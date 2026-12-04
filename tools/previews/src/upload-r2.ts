/**
 * Upload `tools/previews/dist/` to Cloudflare R2 (S3-compatible API).
 *
 *   bun run upload-r2             upload everything (manifest.json last)
 *   bun run upload-r2 --dry-run   list what would be uploaded; needs no credentials
 *
 * Credentials come from `@cc/config`: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
 * R2_BUCKET_NAME.
 */
import fs from "node:fs";
import path from "node:path";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getServerEnv, type ServerEnv } from "@cc/config";
import { cacheControlFor, contentTypeFor } from "./assets.ts";
import { DIST_DIR, hasFlag } from "./paths.ts";

const UPLOADABLE =
  /\.(html|js|mjs|css|json|webp|png|jpe?g|gif|svg|ico|woff2?|ttf|otf|mp4|webm|txt)$/i;
/** Non-preview R2 prefixes owned by other trusted pipelines (must never be overwritten by Job 2). */
const RESERVED_PREFIXES = new Set(["logos", "sites"]);
const SAFE_SEGMENT = /^[a-z0-9][a-z0-9._-]*$/i;
const CONCURRENCY = 16;

export interface UploadEntry {
  key: string;
  file: string;
  contentType: string;
  cacheControl: string;
  bytes: number;
}

/** Order matters: assets before the pages that reference them, `manifest.json` last. */
function uploadRank(key: string): number {
  if (key === "manifest.json") return 3;
  if (key.endsWith(".html")) return 2;
  if (key.endsWith(".json")) return 1;
  return 0;
}

function isAllowedUploadKey(key: string): boolean {
  if (!key || key.startsWith("/") || key.includes("\\") || key.includes("\0")) return false;
  if (key === "manifest.json") return true;
  const parts = key.split("/");
  if (parts.length < 2) return false;
  const top = parts[0] ?? "";
  if (RESERVED_PREFIXES.has(top.toLowerCase())) return false;
  return parts.every((seg) => seg !== "." && seg !== ".." && SAFE_SEGMENT.test(seg));
}

export function collectUploads(distDir = DIST_DIR): UploadEntry[] {
  if (!fs.existsSync(distDir)) return [];
  const rootReal = fs.realpathSync(distDir);
  const rootPrefix = rootReal.endsWith(path.sep) ? rootReal : `${rootReal}${path.sep}`;
  const entries: UploadEntry[] = [];
  for (const rel of fs.readdirSync(distDir, { recursive: true }).map(String)) {
    const file = path.join(distDir, rel);
    const lstat = fs.lstatSync(file);
    // Reject symlinks and directories from untrusted preview build artifacts.
    if (lstat.isSymbolicLink() || !lstat.isFile()) continue;
    if (!UPLOADABLE.test(rel)) continue;
    const real = fs.realpathSync(file);
    if (!real.startsWith(rootPrefix)) continue;
    const key = rel.split(path.sep).join("/");
    if (!isAllowedUploadKey(key)) continue;
    entries.push({
      key,
      file: real,
      contentType: contentTypeFor(key),
      cacheControl: cacheControlFor(key),
      bytes: lstat.size,
    });
  }
  return entries.sort(
    (a, b) => uploadRank(a.key) - uploadRank(b.key) || a.key.localeCompare(b.key),
  );
}

export function r2Client(env: ServerEnv): S3Client {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
    throw new Error(
      "R2 is not configured: set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY",
    );
  }
  return new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });
}

async function uploadAll(client: S3Client, bucket: string, entries: UploadEntry[]) {
  // Upload in rank tiers so a tier only starts once the files it references are in place.
  const tiers = new Map<number, UploadEntry[]>();
  for (const e of entries)
    tiers.set(uploadRank(e.key), [...(tiers.get(uploadRank(e.key)) ?? []), e]);
  let done = 0;
  for (const rank of [...tiers.keys()].sort()) {
    const queue = [...(tiers.get(rank) ?? [])];
    await Promise.all(
      Array.from({ length: CONCURRENCY }, async () => {
        for (let e = queue.shift(); e; e = queue.shift()) {
          await client.send(
            new PutObjectCommand({
              Bucket: bucket,
              Key: e.key,
              Body: fs.readFileSync(e.file),
              ContentType: e.contentType,
              CacheControl: e.cacheControl,
            }),
          );
          if (++done % 250 === 0) console.log(`[r2] ${done}/${entries.length}`);
        }
      }),
    );
  }
  return done;
}

async function main() {
  const dryRun = hasFlag(process.argv, "dry-run");
  const env = getServerEnv();
  const entries = collectUploads();
  if (!entries.length) throw new Error(`Nothing to upload: ${DIST_DIR} is empty or missing`);
  const mb = (entries.reduce((n, e) => n + e.bytes, 0) / 1024 / 1024).toFixed(1);
  const immutable = entries.filter((e) => e.cacheControl.includes("immutable")).length;
  console.log(
    `[r2] ${entries.length} files (${mb} MB, ${immutable} immutable) → bucket "${env.R2_BUCKET_NAME}"`,
  );
  if (dryRun) {
    for (const e of entries.slice(0, 20))
      console.log(`  ${e.key}  ${e.contentType}  ${e.cacheControl}`);
    if (entries.length > 20) console.log(`  … ${entries.length - 20} more`);
    console.log("[r2] dry run: nothing uploaded");
    return;
  }
  const uploaded = await uploadAll(r2Client(env), env.R2_BUCKET_NAME, entries);
  console.log(`[r2] uploaded ${uploaded} files`);
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
