/**
 * Publish `dist/` (from `build-sites`): screenshots to R2 under `sites/`, then rows to Postgres.
 *
 *   bun run publish-sites --dry-run   validate and print the plan; needs no credentials
 *   bun run publish-sites             upload + upsert (R2_* and DATABASE_URL from @cc/config)
 *   bun run publish-sites --skip-upload   database only (local development against local images)
 *
 * Idempotent: images live under content-hashed keys (existing keys are skipped), rows are upserted
 * by id, and rows for screens/parts/sites no longer in git are deleted in the same transaction.
 * Takedowns stay down: publishing never clears `archived` on a site someone archived by hand.
 * Matches are filtered to previews that exist in `app.previews`; an approved part with no live
 * match is published as a draft, so a page never shows a part without components to offer.
 */
import fs from "node:fs";
import path from "node:path";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getServerEnv, type ServerEnv } from "@cc/config";
import { liveMatches } from "@cc/core/sites";
import { inArray, not, previews, siteParts, siteScreens, sites, sql, withDbClient } from "@cc/db";
import type { Rows } from "./build.ts";
import { DIST_DIR, hasFlag } from "./paths.ts";

export const IMMUTABLE = "public, max-age=31536000, immutable";

export interface Plan {
  rows: Rows;
  /** Part ids published as draft because none of their matches exist any more. */
  demoted: string[];
  /** Match ids dropped because the preview is gone. */
  droppedMatches: number;
}

/** Apply the rules that need the live catalog: only existing previews, approved needs a match. */
export function planPublish(rows: Rows, previewExists: (id: string) => boolean): Plan {
  if (!rows.sites.length)
    throw new Error("Refusing to publish an empty bundle (it would delete every site)");
  const demoted: string[] = [];
  let droppedMatches = 0;
  const parts = rows.parts.map((part) => {
    const all = part.matches ?? [];
    const kept = liveMatches(all, previewExists, all.length);
    droppedMatches += all.length - kept.length;
    let status = part.status;
    if (status === "approved" && kept.length === 0) {
      status = "draft";
      demoted.push(part.id);
    }
    return { ...part, matches: kept, status };
  });
  const screenIds = new Set(rows.screens.map((s) => s.id));
  const orphan = parts.find((p) => !screenIds.has(p.screenId));
  if (orphan) throw new Error(`Part ${orphan.id} points at a missing screen ${orphan.screenId}`);
  return { rows: { ...rows, parts }, demoted, droppedMatches };
}

export function readRows(dir = DIST_DIR): Rows {
  const file = path.join(dir, "rows.json");
  if (!fs.existsSync(file)) throw new Error(`No ${file}. Run \`bun run build-sites\` first.`);
  return JSON.parse(fs.readFileSync(file, "utf8")) as Rows;
}

export function imageFiles(dir = DIST_DIR): { key: string; file: string }[] {
  const root = path.join(dir, "sites");
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root, { recursive: true })
    .map(String)
    .filter((rel) => /\.(webp|png)$/.test(rel) && fs.statSync(path.join(root, rel)).isFile())
    .map((rel) => ({ key: `sites/${rel.split(path.sep).join("/")}`, file: path.join(root, rel) }))
    .sort((a, b) => a.key.localeCompare(b.key));
}

function r2(env: ServerEnv): S3Client {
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

async function upload(client: S3Client, bucket: string, files: { key: string; file: string }[]) {
  let uploaded = 0;
  const queue = [...files];
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let f = queue.shift(); f; f = queue.shift()) {
        const exists = await client
          .send(new HeadObjectCommand({ Bucket: bucket, Key: f.key }))
          .then(() => true)
          .catch(() => false);
        if (exists) continue;
        await client.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: f.key,
            Body: fs.readFileSync(f.file),
            ContentType: f.key.endsWith(".png") ? "image/png" : "image/webp",
            CacheControl: IMMUTABLE,
          }),
        );
        uploaded++;
      }
    }),
  );
  return uploaded;
}

const excluded = (column: string) => sql.raw(`excluded."${column}"`);

async function writeRows(databaseUrl: string, plan: Plan) {
  const { rows } = plan;
  return withDbClient(databaseUrl, async (db) => {
    const [tables] = await db.execute<{ ok: boolean }>(
      sql`select to_regclass('app.sites') is not null and to_regclass('app.site_parts') is not null as ok`,
    );
    if (!tables?.ok) {
      throw new Error(
        "The sites tables do not exist yet. Run `bun run db:migrate` once (see docs/runbook.md), then re-run.",
      );
    }
    const known = new Set((await db.select({ id: previews.id }).from(previews)).map((r) => r.id));
    const live = planPublish(rows, (id) => known.has(id));
    const slugs = live.rows.sites.map((s) => s.slug);
    await db.transaction(async (tx) => {
      await tx
        .insert(sites)
        .values(live.rows.sites)
        .onConflictDoUpdate({
          target: sites.slug,
          set: {
            name: excluded("name"),
            url: excluded("url"),
            category: excluded("category"),
            summary: excluded("summary"),
            ossAlternativeTo: excluded("oss_alternative_to"),
            captureMethod: excluded("capture_method"),
            builtWith: excluded("built_with"),
            position: excluded("position"),
            hero: excluded("hero"),
            logo: excluded("logo"),
            // A takedown made in the database survives every later publish.
            archived: sql`${sites.archived} or excluded."archived"`,
            updatedAt: sql`now()`,
          },
        });
      await tx.delete(sites).where(not(inArray(sites.slug, slugs)));
      const screens = live.rows.screens.map((s) => ({ ...s, capturedAt: new Date(s.capturedAt) }));
      await tx
        .insert(siteScreens)
        .values(screens)
        .onConflictDoUpdate({
          target: siteScreens.id,
          set: Object.fromEntries(
            [
              "slug",
              "title",
              "position",
              "image_light",
              "image_dark",
              "image_phone",
              "thumb",
              "width",
              "height",
              "phone_width",
              "phone_height",
              "captured_at",
              "source_url",
              "patterns",
              "mode",
              "density",
              "themes",
              "why",
              "specs",
              "reference_status",
            ].map((c) => [c.replace(/_([a-z])/g, (_, l: string) => l.toUpperCase()), excluded(c)]),
          ),
        });
      await tx.delete(siteScreens).where(
        not(
          inArray(
            siteScreens.id,
            screens.map((s) => s.id),
          ),
        ),
      );
      if (live.rows.parts.length) {
        await tx
          .insert(siteParts)
          .values(live.rows.parts)
          .onConflictDoUpdate({
            target: siteParts.id,
            set: Object.fromEntries(
              [
                "slug",
                "label",
                "component_type",
                "position",
                "box",
                "box_phone",
                "crop",
                "built_with",
                "built_with_name",
                "built_with_url",
                "built_with_note",
                "notes",
                "matches",
                "status",
              ].map((c) => [
                c.replace(/_([a-z])/g, (_, l: string) => l.toUpperCase()),
                excluded(c),
              ]),
            ),
          });
      }
      await tx
        .delete(siteParts)
        .where(not(inArray(siteParts.id, live.rows.parts.map((p) => p.id).concat(["-"]))));
    });
    return live;
  });
}

function summary(plan: Plan): string {
  const count = (s: string) => plan.rows.parts.filter((p) => p.status === s).length;
  const refs = plan.rows.screens.filter((s) => s.referenceStatus === "approved").length;
  return `${plan.rows.sites.length} sites, ${plan.rows.screens.length} screens (${refs} approved references), ${plan.rows.parts.length} parts (${count("approved")} approved, ${count("draft")} draft, ${count("hidden")} hidden)`;
}

async function main() {
  const dryRun = hasFlag(process.argv, "dry-run");
  const rows = readRows();
  const files = imageFiles();
  const missing = rows.screens
    .flatMap((s) => [s.imageLight, s.imageDark, s.imagePhone, s.thumb])
    .concat(rows.parts.flatMap((p) => [p.crop?.light, p.crop?.dark]))
    .concat(rows.sites.map((site) => site.logo?.key))
    .filter((k): k is string => Boolean(k) && !files.some((f) => f.key === k));
  if (missing.length)
    throw new Error(`Rows reference images missing from dist: ${missing.join(", ")}`);
  if (dryRun) {
    // Without the database every match is assumed live; the real run filters them.
    const plan = planPublish(rows, () => true);
    console.log(`[publish] dry run: ${summary(plan)}; ${files.length} images`);
    for (const s of plan.rows.sites) console.log(`  ${s.slug}${s.archived ? " (archived)" : ""}`);
    console.log("[publish] dry run: nothing uploaded, database not touched");
    return;
  }
  const env = getServerEnv();
  const databaseUrl = env.DATABASE_URL ?? env.DIRECT_DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL (or DIRECT_DATABASE_URL) is not set");
  // Images first, so no row ever points at a key that is not there yet.
  if (hasFlag(process.argv, "skip-upload")) {
    console.log("[publish] --skip-upload: R2 not touched");
  } else {
    const uploaded = await upload(r2(env), env.R2_BUCKET_NAME, files);
    console.log(`[publish] R2: ${uploaded} new of ${files.length} images`);
  }
  const plan = await writeRows(
    databaseUrl,
    planPublish(rows, () => true),
  );
  console.log(`[publish] database: ${summary(plan)}`);
  if (plan.demoted.length)
    console.warn(`[publish] demoted to draft (no live match): ${plan.demoted.join(", ")}`);
  if (plan.droppedMatches)
    console.warn(`[publish] dropped ${plan.droppedMatches} matches to previews that are gone`);
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
