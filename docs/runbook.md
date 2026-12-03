# Kesai runbook

One page for the things that have to happen by hand. Nothing here belongs in git: passwords, API tokens, or connection strings.

## Roll back a Worker

From a checkout with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` set:

```bash
cd apps/web && bunx wrangler rollback          # kesai.dev
cd apps/mcp && bunx wrangler rollback          # mcp.kesai.dev
cd apps/previews && bunx wrangler rollback     # only after kesai-previews is deployed
```

`wrangler deployments list` shows the version ids. Pass one to `wrangler rollback <version>` to pin it. Rollback does not revert the database or R2.

## Database migrations

Schema lives in `packages/db/src/schema.ts` (Postgres schema `app`) and SQL migrations live in `packages/db/drizzle/`. Merging a PR with new files in `packages/db/drizzle/` automatically runs `.github/workflows/migrate-db.yml` (`bun run db:migrate`) against Supabase via `DIRECT_DATABASE_URL`. **Deploy web** also calls that workflow first and only deploys once it succeeds, so the Worker never runs against an older schema. Applied migrations are recorded in `drizzle.__drizzle_migrations`, so each runs once. To run them by hand (same thing the workflow does):

```bash
DIRECT_DATABASE_URL='postgres://…:5432/postgres' bun run db:migrate
```

- **From a schema edit:** edit `packages/db/src/schema.ts`, then run `bun run db:generate -- --name=<short_description>`. Review the generated `.sql` file in `packages/db/drizzle/` and commit it along with `packages/db/drizzle/meta/`.
- **Hand-written raw SQL:** run `bun run db:new -- --name=<short_description>` to create an empty tracked `.sql` file in `packages/db/drizzle/`, write your SQL inside, and commit it. (Never drop an untracked `.sql` file into `packages/db/drizzle/` — `bun run test` and `bun run db:check` fail if `_journal.json` is out of sync.)
- **New tables:** Workers connect as least-privilege roles (`kesai_web_rw` / `kesai_mcp_ro`, see `packages/db/sql/001_least_privilege.sql`), so include explicit `GRANT` statements in the migration SQL whenever you add a table that `kesai-web` or `kesai-mcp` needs to read or write. Guard them on the role existing (see `0002_sites_grants.sql`) so the migration also runs on a fresh or local database without those roles.
- **Keep migrations re-runnable:** `CREATE … IF NOT EXISTS`, constraints in `DO $$ … EXCEPTION WHEN duplicate_object` blocks, `ADD COLUMN IF NOT EXISTS`, no `DROP` (`packages/db/src/migrations.test.ts` enforces all of this; a deliberate drop changes that test in the same PR). Production was built with `db:push` before migrations existed; don't `db:push` to it any more.
- **Known drift, left alone:** `db:push` always wants to re-set the `'{}'` array defaults on `app.compare_sets` (a drizzle-kit quirk); the migrations don't touch existing tables, so this stays as it is.
- **Brand-new database:** run `bun run db:migrate`, then `packages/db/sql/001_least_privilege.sql` (it creates the roles and grants on the base tables), then apply the grant migrations by hand, since they already ran (as no-ops) before the roles existed: `psql "$DIRECT_DATABASE_URL" -f packages/db/drizzle/0002_sites_grants.sql`. Production already has the roles, so this is only for new environments.

## Pause preview builds

In the GitHub repo settings, set the Actions variable `PREVIEWS_ENABLED` to `false`. The Build previews workflow skips ingest, build, and publish until it is `true` again. Pages keep serving the last R2 objects and the last catalog rows.

## Sites (/sites)

Teardowns of real product UI live in `tools/sites/content/` (reviewed JSON + webp screenshots).
The **Publish sites** workflow uploads screenshots to R2 under `sites/` and upserts
`app.sites`, `app.site_screens` and `app.site_parts`.

**Nothing to run by hand.** Publish sites runs after every successful **Deploy web** on `main`
(which applies the migrations first, so the tables are always there before publishing), on Mondays
after Build previews (re-matching against new previews), and on demand. It publishes the exact
commit Deploy web deployed, and it's idempotent, so extra runs are harmless. Content-only commits
(`tools/sites/**`) also trigger Deploy web, so they flow through the same path. Until the first
publish, `/sites` shows its empty state and nothing else changes.

**Republish now.** Actions → Publish sites → Run workflow (or
`gh workflow run "Publish sites" --repo saisharan221/component-library`).

**Pause / stop.** Set the Actions variable `SITES_ENABLED` to `false`
(`gh variable set SITES_ENABLED --body false --repo saisharan221/component-library`). Unset or any
other value means enabled. Pages keep serving the last published rows.

**Takedown.** A product asks to be removed (or a screenshot shows something it shouldn't):

1. Hide it now, without a deploy: `update app.sites set archived = true where slug = '<slug>';`
   Archived sites disappear from `/sites`, search, the sitemap, the "Seen in" strips and MCP.
   Publishing never un-archives a site, so this holds until someone clears it by hand.
2. Make it permanent in git: set `"archived": true` in `tools/sites/content/<slug>/site.json`, or
   delete the folder (the next publish then deletes its rows).
3. Delete the R2 prefix `sites/<slug>/`.

To take one screen out of MCP `find_references` without removing it from `/sites`, set its
`"reference"` to `"hidden"` with a `"referenceReview"` note and publish, or
`update app.site_screens set reference_status = 'hidden' where id = '<site>/<screen>';`.

To hide a single part instead, set its `"status"` to `"hidden"` with a `"review"` note and
publish, or `update app.site_parts set status = 'hidden' where id = '<site>/<screen>/<part>';`.

## Rotate credentials

Do these one at a time. Confirm `https://kesai.dev/api/health` and `https://mcp.kesai.dev/health` both return `"dbConfigured": true` before rotating the next secret.

**Database.** Run `packages/db/sql/001_least_privilege.sql` in the Supabase SQL editor, (it leaves
the sites grants from migration `0002_sites_grants` in place). Set passwords there (`ALTER ROLE ... PASSWORD`), never in the repo. Create two Hyperdrive configs on the Supavisor **session pooler, port 5432** with explicit connection limits summing under Supabase's 15-slot session cap (`8 + 5 = 13 < 15`) and query caching enabled:

```bash
bunx wrangler hyperdrive create kesai-web-rw \
  --connection-string 'postgres://kesai_web_rw.<project-ref>:<password>@<pooler-host>:5432/postgres' \
  --origin-connection-limit 8 --caching-disabled false --max-age 60 --swr 300
bunx wrangler hyperdrive create kesai-mcp-ro \
  --connection-string 'postgres://kesai_mcp_ro.<project-ref>:<password>@<pooler-host>:5432/postgres' \
  --origin-connection-limit 5 --caching-disabled false --max-age 60 --swr 300
```

Put the new ids in `apps/web/wrangler.jsonc` and `apps/mcp/wrangler.jsonc`, deploy both Workers, then delete the old Hyperdrive configs. Do **not** point Hyperdrive at port 6543 (Supavisor transaction mode hangs Hyperdrive's session handshake); instead keep Hyperdrive on port 5432 with bounded `origin-connection-limit` (`8 + 5 = 13 < 15`), while CI batch jobs (`ingest`, `logos`, `compare`, `sync-db`) use port 6543 (`DATABASE_URL`) so they never compete for session slots. Migrations stay on port 5432 (`DIRECT_DATABASE_URL`).

**R2.** Create a new access key on the `kesai-previews` bucket, update the GitHub Actions secrets `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`, then delete the old key.

**Cloudflare.** Roll `CLOUDFLARE_API_TOKEN` (Workers deploy). Update the GitHub secret, deploy once, then revoke the old token.

## Preview response headers

`previews.kesai.dev` is a public R2 custom domain, which cannot attach `X-Content-Type-Options` or `Content-Security-Policy`. `apps/previews` is the Worker that does. Before the first deploy, remove the custom domain from the R2 bucket (the bucket itself stays). Then set the Actions variable `DEPLOY_PREVIEWS_ENABLED` to `true` and run the Deploy previews workflow. HTML responses send `Content-Security-Policy: frame-ancestors https://kesai.dev https://www.kesai.dev` and every object sends `X-Content-Type-Options: nosniff`.

## www to apex

`https://www.kesai.dev/*` 301s to `https://kesai.dev/*` inside the kesai-web Worker. No Cloudflare Redirect Rule is required once that deploy is live.

## Takedown and opt-out

A library opt-out is a row in `app.submissions` with `kind = 'opt_out'`. To take a library down immediately:

1. Set `archived = true` on `app.libraries` for that slug (the sitemap and directory skip archived libraries).
2. Delete its preview rows (`app.previews`) and remove its id from `app.compare_sets.entry_ids`.
3. Delete the R2 prefix `<slug>/` and `logos/128/<slug>.png`.
4. Set `PREVIEWS_ENABLED` as above if a rebuild would otherwise put it back, and add the slug to the registry skip list before the next ingest.

Confirm the library URL 404s and the compare page no longer shows it.

## WordPress.com marketing blog (`CMS_ORIGIN`)

`kesai.dev/blog`, `/blog/<slug>`, `/blog/rss.xml` and the blog entries in `/sitemap.xml` are rendered natively by the `kesai-web` Worker from a WordPress.com site. Content is read from WordPress.com's public REST API (`public-api.wordpress.com/wp/v2/sites/<host>`), which serves published posts on every plan (Free included) with no plugin and no token. Drafts and private posts are never fetched.

1. Point the Worker at the site. Either set the GitHub Actions variable `CMS_ORIGIN=https://<your-site>.wordpress.com` (Settings → Secrets and variables → Actions → Variables) and run **Deploy web**, which passes `--var CMS_ORIGIN:…` to `wrangler deploy`; or set it directly on the Worker with `cd apps/web && bunx wrangler secret put CMS_ORIGIN`. A secret survives later deploys; a plain variable added in the dashboard is replaced by the next `wrangler deploy`. Use one of the two, not both (the binding names would collide).
2. Publish posts on WordPress.com. They appear on `kesai.dev/blog` within about two minutes (60s in-Worker cache plus 60s edge cache), and links between posts are rewritten to `kesai.dev/blog/<slug>`.

Check it with `curl -s https://kesai.dev/api/health` (`"cmsConfigured": true`) and `curl -sI https://kesai.dev/blog/rss.xml`. A custom domain (`https://blog.kesai.dev`) works too: the Worker tries WordPress.com's API for that host first and falls back to `<origin>/wp-json/wp/v2` (self-hosted or Business sites). If WordPress is unreachable, `/blog` shows a short retry message and the sitemap keeps only `/blog`; nothing else on the site is affected. Unset `CMS_ORIGIN` to hide the blog links again.

## Repository settings

The cloud agent token cannot change branch protection, Dependabot security updates, or secret scanning (`Resource not accessible by integration`). Run these as the repo owner. The check name is `ci` (the job in `.github/workflows/ci.yml`).

```bash
gh api -X PUT repos/saisharan221/component-library/branches/main/protection \
  --input - <<'JSON'
{
  "required_status_checks": { "strict": true, "contexts": ["ci"] },
  "enforce_admins": true,
  "required_pull_request_reviews": null,
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON

gh api -X PUT repos/saisharan221/component-library/vulnerability-alerts
gh api -X PUT repos/saisharan221/component-library/automated-security-fixes
gh api -X PATCH repos/saisharan221/component-library --input - <<'JSON'
{
  "security_and_analysis": {
    "secret_scanning": { "status": "enabled" },
    "secret_scanning_push_protection": { "status": "enabled" }
  }
}
JSON
```

Secret scanning on a private repository needs GitHub Advanced Security. If the last call returns a plan error, that is the blocker. Do not make the repository public to turn it on.

`.github/dependabot.yml` already opens weekly version PRs for bun and GitHub Actions. The two `gh api` calls above turn on vulnerability alerts and Dependabot security updates.

## Uptime

`.github/workflows/uptime.yml` requests both health URLs every 15 minutes and fails unless each body contains `"dbConfigured": true`. A failure emails repository watchers who have Actions notifications on. That is the alert.
