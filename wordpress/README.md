# Headless WordPress (blog CMS)

WordPress only stores and serves the blog content over REST. The Astro site renders it, using `packages/wp-loader`. See `docs/specs/08-blog-wordpress.md` and `ARCHITECTURE.md` §3.

```bash
pnpm wp:up                               # WordPress + MariaDB on the port in site.config.ts WP_API_URL (8088)
./wordpress/setup.sh                     # install, configure, seed; safe to rerun
node wordpress/publish-test-post.mjs     # 08.7: publish a post over REST with Basic auth, as Videntic does
node packages/wp-loader/scripts/live-check.mjs   # what the site's loader gets from it
pnpm wp:down                             # stop (data stays in Docker volumes)
```

| File | What it does |
|---|---|
| `docker-compose.yml` | `wordpress` (Apache, port `WP_PORT`, default 8088), `db` (MariaDB, named volume), `wpcli` (one-shot wp-cli, profile `cli`) |
| `setup.sh` | Reads `WP_ADMIN_USER`/`WP_ADMIN_PASSWORD` from `.env`, and URLs/names from `site.config.ts`. Installs core, sets permalinks to `/blog/%postname%/`, installs Yoast SEO, copies Videntic's connector from `~/Videntic/videntic/apps/agent-worker/wordpress-connector/` (override with `VIDENTIC_CONNECTOR_SRC`), creates `videntic` (Author) and `site-reader` (Editor), writes their application passwords to `.env` (`WP_READ_*`, `WP_VIDENTIC_*`), writes `GH_DISPATCH_TOKEN` into `wp-config.php` if `.env` has one, then seeds posts |
| `mu-plugins/headless.php` | 301s front-end views to `SITE_URL` plus the same path, sends `X-Robots-Tag: noindex` on every response, and on publish/update/trash POSTs `repository_dispatch` (`wp-content-changed`), or logs `dispatch skipped` without a token |
| `seed/build-seed.mjs` | Builds `seed/posts.json` and the card images in `seed/images/`. Post 2 and 3 numbers come from `.overnight/previews/*.json` and `apps/previews/dist/manifest.json`; rerun it to refresh them, then rerun `setup.sh` |
| `seed/seed.php` | Creates or updates the seed posts by slug (run by `setup.sh`) |

Check the redirect: `curl -I http://localhost:8088/blog/<slug>/` should return 301 to `SITE_URL` with `X-Robots-Tag: noindex`.
Dispatch log: `docker compose -f wordpress/docker-compose.yml logs wordpress | grep dispatch`.
