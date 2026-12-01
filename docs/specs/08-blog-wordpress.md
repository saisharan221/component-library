# Part 08: Blog with headless WordPress (local tonight)

**Purpose:** WordPress is the CMS, so Videntic can publish there (the contest requires Videntic for growth content). Astro renders the blog on the main site. Read `ARCHITECTURE.md` §3 first: Videntic connects through application passwords (HTTPS required in production), detects the SEO plugin, and ships its own connector plugin, whose head output must be re-rendered by Astro.

## Tasks
- [x] 08.1 **`wordpress/docker-compose.yml`:** WordPress + MariaDB on port 8088, a named volume, a `wp-cli` service. `pnpm wp:up` / `pnpm wp:down`.
- [x] 08.2 **`wordpress/setup.sh`** (idempotent):
  - install WordPress with admin credentials from `.env`
  - set permalinks to `/blog/%postname%/`
  - install and activate **Yoast SEO**
  - **copy** Videntic's connector plugin from `~/Videntic/videntic/apps/agent-worker/wordpress-connector/` (read-only source; never edit that repo) and activate it
  - install our must-use plugin
  - create users `videntic` (Author) and `site-reader` (Editor), and generate an application password for `site-reader` into the local `.env`
- [x] 08.3 **`wordpress/mu-plugins/headless.php`:**
  - 301-redirect front-end views to `SITE_URL` plus the same path
  - `X-Robots-Tag: noindex` on the WordPress host
  - on publish, update or trash, POST GitHub `repository_dispatch` (`wp-content-changed`) **only if** `GH_DISPATCH_TOKEN` is defined; otherwise do nothing and log
- [x] 08.4 **Seed 3 real posts** (not lorem ipsum), with Yoast titles and descriptions, a featured image (a generated branded card) and categories:
  - "How we build live previews from component registries"
  - "What {N} component previews taught us about library setup" (use real numbers from tonight's logs)
  - "Date pickers compared: what's actually different"
- [x] 08.5 **Astro WordPress loader** (Content Layer):
  - fetch `/wp-json/wp/v2/posts?_embed` (paged); read protected meta with `context=edit` using `site-reader`'s application password
  - **mapping:** title (Videntic or Yoast title, capped at 60 characters), description (Videntic or Yoast description, falling back to the excerpt), `_videntic_json_ld` as escaped JSON-LD, `_videntic_head_html` limited to `<link>`/`<meta>`
  - **never** use WordPress's robots value or canonical
  - sanitise content HTML and download featured images into the build
- [ ] 08.6 **Pages:** `/blog` (list), `/blog/[slug]` (`BlogPosting` JSON-LD, reading time, related compare pages), `/blog/rss.xml`.
- [ ] 08.7 **End-to-end proof:** publish a 4th post via `POST /wp-json/wp/v2/posts` with Basic auth (the same path Videntic uses), rebuild the site, and confirm it appears at `/blog/<slug>` with the right title, description and JSON-LD. Record the result in `MORNING.md`.

## Acceptance
- `pnpm wp:up && ./wordpress/setup.sh` works twice in a row (idempotent).
- 4 posts render on `/blog`; each has a correct title, description, canonical on `SITE_URL`, and no `noindex`.
- `curl -I http://localhost:8088/blog/<slug>/` returns a 301 to the site, with `X-Robots-Tag: noindex`.
- With `GH_DISPATCH_TOKEN` unset, publishing logs "dispatch skipped" and doesn't error.
