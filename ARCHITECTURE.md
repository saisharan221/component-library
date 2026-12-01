# Architecture: Astro site + headless WordPress blog + component previews

Decided Dec 1, 2026. Sources:
- Videntic's own Astro site (`Videntic/astro-landing-page/web`).
- Videntic's WordPress publisher (`videntic/apps/api/src/content-generation/wordpress-content.service.ts`, `cms-changes/wordpress-cms-site.ts`).
- The competitor teardown (`TEARDOWN.md`).
- Public Astro and headless-WordPress guides.

## The shape
```
                      GitHub repo: component-library (this repo)
                      └─ GitHub Actions builds & deploys everything
                                   │
 ┌─────────────────────────────────┼───────────────────────────────────┐
 │                                 │                                   │
 ourdomain.com                     previews.ourdomain.com              cms.ourdomain.com
 Astro, static output              one HTML bundle per component       WordPress (headless)
 Cloudflare (Workers static        Cloudflare (separate project,       Videntic publishes posts here
 assets), free                     separate origin), free              via REST + application password
 /                 home            /<lib>/<component>.html             front end redirects to ourdomain.com
 /compare/<type>   compare pages   (sandboxed iframes from the site)   noindex, only the REST API is used
 /libraries/<lib>  library pages
 /c/<lib>/<comp>   component pages
 /blog/<slug>      posts pulled from WordPress at build time
```

## Why this setup
- **Astro, building plain HTML pages, is ideal for SEO and AI crawlers.** Every page is fully rendered HTML, fast, and cheap to host. React is used only where interaction is needed: the compare grid, the theme toggle, shortlists.
- **Videntic's own site uses Astro on Cloudflare** (Astro 7, `@astrojs/cloudflare`, Tailwind 4, React islands, a build that regenerates CSP hashes, IndexNow notification). Reusing that stack means its patterns, scripts and lessons carry over.
- **WordPress is headless.** Videntic publishes with `POST {site}/wp-json/wp/v2/...` and Basic auth (username + **application password**), and detects the SEO plugin (`yoast | rank_math | aioseo | seopress | none`). So we need a **real self-hosted WordPress** with the REST API and application passwords enabled. Whether WordPress.com's free plan supports this is unverified, and it has no plugins, so avoid it.
- **Previews live on a separate origin.** Libraries' CSS collides, and both multi-library competitors isolate previews the same way. We add `sandbox="allow-scripts"`, which 21st.dev skips.

## 1. Astro site (`apps/site`)
- **Output:** static (`output: 'static'`). No server needed. If we later want account features, add the Cloudflare adapter and set `prerender = false` only on those routes, as Videntic's site does.
- **Integrations:**
  - `@astrojs/sitemap`
  - `@astrojs/rss` (for `/blog/rss.xml`)
  - `@astrojs/react` (islands only)
  - Tailwind 4 via `@tailwindcss/vite`
- **Content collections (Astro Content Layer):**
  - `libraries` and `components`: loaded from generated JSON in `packages/registry/data/*.json`, which the import script writes.
  - `posts`: a **custom WordPress loader** that runs at build time:
    - Fetches `GET https://cms.ourdomain.com/wp-json/wp/v2/posts?status=publish&per_page=100&_embed`, paging through all results.
    - Maps title, slug, date, modified date, `content.rendered` (cleaned with `sanitize-html`, as Videntic's site does), excerpt, featured image, categories and author.
    - Takes SEO fields from `yoast_head_json` (title, description, og:image).
    - **Never copies Yoast's `robots`.** The WordPress host is noindexed, so its robots value says noindex and would de-index our blog.
- **SEO and AI basics on every page:**
  - Canonical URL on the main domain.
  - Open Graph image generated per page at build time.
  - JSON-LD: `WebSite`, `BreadcrumbList`, `SoftwareSourceCode`/`ItemList` on compare pages, `BlogPosting` on posts.
  - `robots.txt` that allows AI crawlers.
  - `llms.txt` and `llms-full.txt` (generated at build time).
  - IndexNow submit after each deploy (port Videntic's `scripts/notify-indexnow.mjs`).
- **Compare pages:** one Astro page per component type. The facts are server-rendered: library, props summary, licence, version, install command, keyboard support. A React island holds the iframe grid, theme toggle and shortlist (state kept in the URL, e.g. `?pick=lib-a,lib-c`).
- **Analytics:** GA4 is the contest's likely measurement, so confirm with the judge. Tag outbound share links with `utm_medium=social` only if the judge allows it.

## 2. Preview bundles (`apps/previews` + `packages/registry`)
1. **Import (`packages/registry/scripts/import.mjs`):**
   - Read shadcn's `registries.json` and our hand-picked allowlist (about 10 libraries).
   - For each item, fetch `registry-item` JSON. It includes file `content`, dependencies and `registryDependencies`.
   - **Pin versions** and write `data/*.json`.
2. **Build (`apps/previews`):**
   - For each component, generate a tiny entry: a React root that renders the demo and reads `?theme=` / `?mode=`.
   - Build with Vite and a single-file plugin into `dist/<lib>/<component>.html`, one self-contained file like 21st.dev's (~300–400 KB).
   - Each library is built with **its own CSS variables and Tailwind setup**, so it looks like itself.
3. **Thumbnails:** Playwright screenshots each bundle in light and dark into `.webp` at build time.
4. **Deploy:** a separate Cloudflare project on `previews.ourdomain.com` with long cache headers (`immutable`, file names include a content hash).
5. **On the site:** `<iframe src="https://previews.ourdomain.com/<lib>/<comp>.<hash>.html?theme=…" sandbox="allow-scripts" loading="lazy" title="<Lib> <Component> preview">`.

## 3. WordPress (headless CMS for the blog)
- **Hosting options:**

  | Option | Monthly cost | Notes |
  |---|---|---|
  | **Small VPS with WordPress** (e.g. Hetzner Cloud, billed monthly; price from memory, check before buying) | ~€4–5 | **Recommended.** Run Dec–Jan only, about 100 SEK in total. Full control: application passwords, Yoast, our plugin. |
  | Cheap shared WordPress host (e.g. Hostinger) | ~€3–5 intro | Usually requires a 12–48-month prepay, renews at roughly $11/mo |
  | WordPress.com | Free, or Business ~$25/mo | Free has no plugins, and application password support is unclear. Avoid. |

- **Setup:** `cms.ourdomain.com` behind Cloudflare, with **HTTPS required**. Videntic connects through WordPress core's `/wp-admin/authorize-application.php` handshake, and WordPress refuses application passwords without SSL.
- **Addresses:** keep both WordPress Address and Site Address = `https://cms.ourdomain.com`, the normal setup that is safest for Videntic's REST calls.
  - Permalinks: `/blog/%postname%/`.
  - Astro publishes the same slug at `ourdomain.com/blog/<slug>`.
  - The must-use plugin 301-redirects `cms…/blog/<slug>` to `ourdomain.com/blog/<slug>`.
  - **Day-1 test:** connect Videntic, publish a test post, and check which URL Videntic records and tracks.
  - **If it records the cms URL and that's a problem:** proxy `ourdomain.com/wp-json/*`, `/wp-admin/*`, `/wp-login.php` and `/wp-content/*` to WordPress with a Cloudflare route, then set Site Address = `https://ourdomain.com`.
- **Videntic SEO Connector plugin:** install it. Videntic's repo ships it in `apps/agent-worker/wordpress-connector`.
  - **What it does:** registers Yoast and Rank Math meta (`_yoast_wpseo_title`, `_yoast_wpseo_metadesc`) for REST, and stores `_videntic_seo_title`, `_videntic_meta_description`, `_videntic_head_html` and `_videntic_json_ld` (Article JSON-LD).
  - **Headless gotcha:** the plugin prints these into *WordPress's* `<head>`, which nobody sees in a headless setup. **The Astro loader must read them through REST and render them itself.** Read with `context=edit` and the application password, kept as a GitHub secret, because protected meta may not be public.
  - **Rendering rules:**
    - Title: Videntic or Yoast title, capped at 60 characters.
    - Description: Videntic or Yoast description, falling back to the excerpt.
    - `_videntic_json_ld`: output as JSON-LD, escaped.
    - `_videntic_head_html`: only `<link>`/`<meta>`, and **ignore any canonical in it**, because our canonical is always the main domain.
  - **Technical-audit fixes for the plugin's virtual robots.txt won't affect the Astro domain.** Make those fixes in code.
- **Plugins:**
  - **Yoast SEO** (free): Videntic detects it and writes SEO meta.
  - A tiny **must-use plugin** of our own that:
    1. Redirects front-end visits to the same path on `ourdomain.com`.
    2. Sends `X-Robots-Tag: noindex` on the WordPress host.
    3. On `transition_post_status → publish` (and on update or trash), calls GitHub `repository_dispatch` (`event_type: wp-content-changed`) with a fine-grained token kept in `wp-config.php`.
- **Users:** a dedicated `videntic` user with the Author or Editor role and its own application password. Connect it in Videntic, which publishes via the REST API.
- **Security:** lock down `xmlrpc.php`, keep `/wp-admin` behind Cloudflare Access or Basic auth, and update automatically.

## 4. GitHub Actions
| Workflow | Triggers | Does |
|---|---|---|
| `deploy-site.yml` | push to `main`, `repository_dispatch: wp-content-changed`, nightly `cron` | install, build Astro (pulls WordPress posts and registry data), deploy to Cloudflare, IndexNow submit for changed URLs |
| `build-previews.yml` | push touching `packages/registry` or `apps/previews`, weekly `cron` | import registries, build bundles and thumbnails, deploy the previews project |
| `validate.yml` | pull requests | type check, links check, HTML/SEO checks (port Videntic's `verify-seo` and `audit-links` ideas), Playwright smoke test |

Secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `WP_API_URL`, `WP_READ_USER` + `WP_READ_APP_PASSWORD`. The last two belong to a separate read-only Editor user, used to read the protected SEO meta with `context=edit`. Don't reuse Videntic's credential.

## 5. Repo layout
```
component-library/
  apps/site/            Astro
  apps/previews/        Vite builder for preview bundles
  packages/registry/    import scripts + generated data (JSON)
  wordpress/            mu-plugin source + setup notes (deployed to the VPS by hand)
  .github/workflows/
  PLAN.md  TEARDOWN.md  ARCHITECTURE.md
```
pnpm workspace, Node 24 (same as Videntic's site).

## 6. Budget (1,000 SEK)
| Item | SEK |
|---|---|
| Domain | ~150 |
| WordPress VPS, Dec–Jan | ~100 |
| Cloudflare, GitHub Actions, GA4 | 0 |
| Buffer | ~750 |

## 7. Pens-down notes (confirm with the judge)
- **Nightly rebuild and weekly preview sync after Jan 1:** "site working" or growth work?
- **Do not schedule WordPress posts into Jan 1–14** unless the judge allows it.

## Open decisions
1. Domain name, which decides the subdomains.
2. VPS (recommended) or a prepaid shared host.
3. Cloudflare static (recommended, matches Videntic) or GitHub Pages (simpler, but no separate preview origin headers, and weaker control over caching and redirects).
