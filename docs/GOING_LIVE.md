# Going live

Everything needed to deploy is written but switched off. Nothing deploys until the repo variable `DEPLOY_ENABLED` is set to `true`.

> **Sai must add these.** Secrets, variables and the `production` environment need repo admin rights. Keenan isn't a repo admin.
> Settings → Secrets and variables → Actions (secrets and variables tabs), and Settings → Environments → `production`.

## Workflows

| File | Runs on | Does | While `DEPLOY_ENABLED` is unset |
|---|---|---|---|
| `.github/workflows/validate.yml` | pull requests | WordPress loader unit tests, `astro check`, build, offline link check (lychee), Playwright smoke | runs normally, deploys nothing |
| `.github/workflows/deploy-site.yml` | push to `main`, `repository_dispatch: wp-content-changed`, nightly 02:41 UTC, manual | builds the site (WordPress posts, registry data, previews manifest), deploys to Cloudflare Pages, submits changed URLs to IndexNow | push builds only; cron/dispatch builds and the deploy job are skipped |
| `.github/workflows/build-previews.yml` | weekly (Mon 03:17 UTC), pushes touching `apps/previews/**` or `packages/registry/**`, manual | ingest, preview pipeline (resumable via cache), deploys `apps/previews/dist` to its own Cloudflare Pages project | both jobs skipped |

Every deploy job has `if: ${{ vars.DEPLOY_ENABLED == 'true' }}` and uses the `production` environment, so required reviewers can be added there if wanted.

## Repository secrets

| Secret | Used by | What it is |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | deploy-site, build-previews | API token with **Cloudflare Pages: Edit** on the account |
| `CLOUDFLARE_ACCOUNT_ID` | deploy-site, build-previews | Cloudflare account ID |
| `WP_READ_USER` | deploy-site, validate | `site-reader` (WordPress Editor used only to read posts with `context=edit`) |
| `WP_READ_APP_PASSWORD` | deploy-site, validate | that user's application password. Don't reuse Videntic's credential |
| `INDEXNOW_KEY` | deploy-site | any 32-character hex string; the workflow publishes `/<key>.txt` and submits changed URLs. Optional: without it IndexNow is skipped |

## Repository variables

| Variable | Example | Notes |
|---|---|---|
| `DEPLOY_ENABLED` | `true` | the single switch. Leave unset until launch |
| `SITE_URL` | `https://ourdomain.com` | required once deploying (canonical, IndexNow, previews CORS) |
| `PREVIEW_ORIGIN` | `https://previews.ourdomain.com` | the site build downloads `manifest.json` from here |
| `WP_API_URL` | `https://cms.ourdomain.com` | WordPress origin the blog loader reads |
| `SITE_NAME` | `CompareComponents` | optional; falls back to `site.config.ts` |
| `CF_PAGES_PROJECT_SITE` | `comparecomponents` | Cloudflare Pages project for the site |
| `CF_PAGES_PROJECT_PREVIEWS` | `comparecomponents-previews` | Cloudflare Pages project for previews |

Unset variables fall back to `site.config.ts`, so only set what differs from it.

## WordPress side

1. Run the stack on the VPS (`wordpress/docker-compose.yml` works there too, behind HTTPS). Then run `./wordpress/setup.sh` with `WP_API_URL` and `SITE_URL` set to the production values. It installs Yoast and the Videntic connector, the must-use plugin, the `videntic` and `site-reader` users, and the permalinks.
2. **Rebuild on publish:** create a fine-grained GitHub token for `saisharan221/component-library` with **Contents: Read and write**, the permission `repository_dispatch` needs. Put it in `.env` on the server as `GH_DISPATCH_TOKEN=` and rerun `setup.sh`, which writes it into `wp-config.php`. Without it, publishing logs `dispatch skipped` and nothing breaks.
3. Copy `site-reader`'s application password from the server's `.env` into the `WP_READ_APP_PASSWORD` secret.
4. Connect Videntic with the `videntic` user (Settings → Users → videntic → Application Passwords).

## Turning it on

1. Create both Cloudflare Pages projects (Direct Upload) and attach the domains.
2. Add the secrets and variables above.
3. Run **Build previews** manually and wait for it to finish (first run: hours).
4. Set `DEPLOY_ENABLED=true`, then run **Deploy site** manually.
5. Check: `curl -I https://cms.ourdomain.com/blog/<slug>/` should return a 301 to the site with `X-Robots-Tag: noindex`, and the site's blog post should have its canonical on `SITE_URL` and no `noindex`.

## Limits to keep in mind

- Cloudflare Pages allows 20,000 files per deployment on the free plan. With about 2,500 previews (HTML, three thumbnails and a source file each, plus shared assets) the previews project gets close. If it goes over, move thumbnails to R2.
- The previews job has a 340-minute timeout. Later runs are incremental thanks to the cache.
