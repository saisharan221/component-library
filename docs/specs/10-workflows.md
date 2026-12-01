# Part 10: Workflows (written, not activated)

**Purpose:** everything needed to go live later with one switch. Nothing deploys tonight.

## Tasks
- [x] 10.1 **`.github/workflows/build-previews.yml`:** weekly cron, plus changes in `apps/previews/**` or `packages/registry/**`. Runs ingest and the preview pipeline (resumable, cached), then uploads `apps/previews/dist` to the previews project (Cloudflare Pages/R2).
- [x] 10.2 **`.github/workflows/deploy-site.yml`:** triggered by a push to `main`, `repository_dispatch: wp-content-changed`, or a nightly cron. Builds the site (pulling WordPress posts and data), deploys to Cloudflare, then submits IndexNow for changed URLs.
- [x] 10.3 **`.github/workflows/validate.yml`** (PRs): install, typecheck, build, link check, Playwright smoke.
- [x] 10.4 **Guards:** every deploy job has `if: ${{ vars.DEPLOY_ENABLED == 'true' }}`. List the required secrets and vars in `README.md` → "Going live". **Note: Sai must add the secrets; Keenan isn't a repo admin.**

## Acceptance
- `actionlint` (or `npx @action-validator/cli`) passes on all workflow files.
- With `DEPLOY_ENABLED` unset, a dry run (`act -n` if available, or manual inspection) shows the deploy jobs skipped.
