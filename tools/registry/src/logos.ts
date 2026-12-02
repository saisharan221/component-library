/**
 * Library marks: each library's own icon (apple-touch-icon, then rel=icon, then /favicon.ico),
 * taken from its homepage HTML, normalised to a 128px PNG with sharp, uploaded to Cloudflare R2 at
 * `logos/128/<slug>.png`, and recorded in `app.libraries.logo_url` (as that key, relative to
 * PREVIEW_ORIGIN). Libraries without a usable icon (tiny/blank/unreadable) get none.
 *
 * Usage:
 *   bun run logos [--dry-run] [--only=slug1,slug2] [--out=<dir>] [--force]
 *
 *   --dry-run   Fetch + normalise icons; no R2 upload, no DB writes. Works without a database
 *               (falls back to the seed lists in data/).
 *   --only      Restrict to these library slugs.
 *   --out       Also save PNGs to <dir>/<slug>.png (with no R2 credentials, this is the only sink).
 *   --force     Re-fetch libraries that already have a logo.
 */
import fs from "node:fs";
import path from "node:path";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getServerEnv } from "@cc/config";
import { inArray, libraries, sql, withDbClient } from "@cc/db";
import sharp from "sharp";
import { databaseUrl, makeLogger, parseArgs } from "./lib/cli.ts";
import { iconCandidates, isSvgWithText, LOGO_DIR, logoKey } from "./lib/icons.ts";
import { get, getBinary, limiter, TOOL_ROOT } from "./lib/net.ts";
import { type CuratedFile, matchesOnly, slugify } from "./normalize.ts";

const args = parseArgs(process.argv.slice(2));
const log = makeLogger("logos");
const env = getServerEnv();
const dbUrl = databaseUrl();

interface Target {
  slug: string;
  name: string;
  homepage: string | null;
  repo: string | null;
  logoUrl: string | null;
}

async function loadTargets(): Promise<Target[]> {
  if (dbUrl) {
    return withDbClient(
      dbUrl,
      (db) =>
        db
          .select({
            slug: libraries.slug,
            name: libraries.name,
            homepage: libraries.homepage,
            repo: libraries.repo,
            logoUrl: libraries.logoUrl,
          })
          .from(libraries),
      { max: 1 },
    );
  }
  if (!args.dryRun) {
    throw new Error("[logos] DATABASE_URL or DIRECT_DATABASE_URL is required (or pass --dry-run).");
  }
  log("no database configured: using data/curated.json as the library list");
  const curated = JSON.parse(
    fs.readFileSync(path.join(TOOL_ROOT, "data/curated.json"), "utf8"),
  ) as CuratedFile;
  return curated.libraries.map((c) => ({
    slug: c.name === "shadcn/ui" ? "shadcn" : slugify(c.namespace ?? c.name),
    name: c.name,
    homepage: c.homepage,
    repo: c.repo ?? null,
    logoUrl: null,
  }));
}

function githubAvatarCandidate(repo: string | null): string | null {
  if (!repo) return null;
  const match = repo.match(/^(?:https?:\/\/github\.com\/)?([A-Za-z0-9_.-]+)\/[A-Za-z0-9_.-]+/);
  return match?.[1] ? `https://github.com/${match[1]}.png?size=128` : null;
}

/** Download candidates in order and return the first that normalises to a non-blank 128px PNG. */
async function fetchLogo(homepage: string | null, repo: string | null): Promise<Buffer | null> {
  const candidates: string[] = [];
  if (homepage) {
    const page = await get(homepage, { bucket: "homepages", timeoutMs: 10_000, retries: 1 });
    if (page.ok && page.body) {
      candidates.push(...iconCandidates(page.body, page.url ?? homepage).slice(0, 4));
    }
  }
  const avatar = githubAvatarCandidate(repo);
  if (avatar) candidates.push(avatar);

  for (const url of candidates) {
    const buf = await getBinary(url);
    if (!buf || buf.length <= 100 || isSvgWithText(buf)) continue;
    try {
      const img = sharp(buf, { density: 300 });
      const meta = await img.metadata();
      if (!meta.width || meta.width < 16) continue;
      const png = await img
        .resize(128, 128, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer();
      const { channels } = await sharp(png).stats();
      // Skip fully transparent or single-colour images (placeholder favicons).
      if (channels.every((c) => c.stdev < 2)) continue;
      return png;
    } catch {
      // not an image sharp can read (e.g. some .ico); try the next candidate
    }
  }
  return null;
}

const r2 =
  env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY
    ? new S3Client({
        region: "auto",
        endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        forcePathStyle: true,
        requestChecksumCalculation: "WHEN_REQUIRED",
        responseChecksumValidation: "WHEN_REQUIRED",
        credentials: {
          accessKeyId: env.R2_ACCESS_KEY_ID,
          secretAccessKey: env.R2_SECRET_ACCESS_KEY,
        },
      })
    : undefined;

if (!args.dryRun && !r2 && !args.out) {
  throw new Error(
    "[logos] R2 credentials (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY) are required, or pass --out/--dry-run.",
  );
}

const targets = (await loadTargets()).filter(
  (t) => (t.homepage || t.repo) && matchesOnly(args.only, { slug: t.slug, name: t.name }),
);
const todo = targets.filter((t) => args.force || !t.logoUrl);
log(`${todo.length} libraries to process (${targets.length - todo.length} already have a logo)`);

const outDir = args.out ? path.resolve(args.out) : undefined;
if (outDir) fs.mkdirSync(outDir, { recursive: true });

const limit = limiter(8);
const found = new Map<string, Buffer>();
await Promise.all(
  todo.map((t) =>
    limit(async () => {
      const png = await fetchLogo(t.homepage, t.repo);
      if (!png) return;
      found.set(t.slug, png);
      if (outDir) fs.writeFileSync(path.join(outDir, `${t.slug}.png`), png);
    }),
  ),
);
log(`logos: ${found.size} of ${todo.length}`);

if (args.dryRun) {
  log("dry run: skipping R2 upload and database writes");
} else if (r2 && found.size) {
  const uploadLimit = limiter(6);
  const uploaded: string[] = [];
  await Promise.all(
    [...found].map(([slug, png]) =>
      uploadLimit(async () => {
        try {
          await r2.send(
            new PutObjectCommand({
              Bucket: env.R2_BUCKET_NAME,
              Key: logoKey(slug),
              Body: png,
              ContentType: "image/png",
              CacheControl: "public, max-age=86400",
            }),
            { abortSignal: AbortSignal.timeout(30_000) },
          );
          uploaded.push(slug);
        } catch (error) {
          log(`upload failed for ${slug}: ${error instanceof Error ? error.message : error}`);
        }
      }),
    ),
  );
  log(`uploaded ${uploaded.length} logos to r2://${env.R2_BUCKET_NAME}/${LOGO_DIR}/`);

  if (dbUrl && uploaded.length) {
    await withDbClient(
      dbUrl,
      async (db) => {
        for (let i = 0; i < uploaded.length; i += 200) {
          const batch = uploaded.slice(i, i + 200);
          await db
            .update(libraries)
            .set({ logoUrl: sql`${`${LOGO_DIR}/`} || ${libraries.slug} || '.png'` })
            .where(inArray(libraries.slug, batch));
        }
      },
      { max: 1 },
    );
    log(`updated logo_url for ${uploaded.length} libraries`);
  }
} else if (!r2) {
  log("R2 not configured: logos saved locally only, database not updated");
}
