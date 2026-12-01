# Part 09: SEO and AI readiness

**Purpose:** make every useful page easy for search engines and AI assistants to read, trust and quote. The contest tiebreaker is AI-answer visibility.

## Tasks
- [ ] 09.1 **Canonical URLs** from `SITE_URL` on every page. Unique titles (under 60 characters) and descriptions (under 155) per page type, with templates fed by data.
- [ ] 09.2 **JSON-LD:**
  - `WebSite` + `SearchAction` (home)
  - `BreadcrumbList` (all)
  - `ItemList` (compare pages and `/libraries`)
  - `SoftwareSourceCode` (component pages)
  - `CollectionPage` (library pages)
  - `BlogPosting` (posts)
  - `FAQPage` (landing FAQ)

  Validate with a local schema check.
- [ ] 09.3 **Citable facts:** every compare page states 3–5 plain-sentence facts computed from data (counts, ranges, primitives, mobile behaviour). Library pages state their item count, licence and primitives in a sentence.
- [ ] 09.4 **`sitemap.xml`** (indexable pages only, with `lastmod` from data), **`robots.txt`** (allow all, including GPTBot, ClaudeBot, PerplexityBot and Google-Extended; disallow `/_kit`, `/shortlist`), and **`llms.txt` + `llms-full.txt`** (generated: what the site is, compare pages with their facts, top libraries).
- [ ] 09.5 **OG images:** generated per compare page (mosaic of entries) and library page at build time (satori or similar). A default for the rest.
- [ ] 09.6 **IndexNow** script, ported from `~/Videntic/astro-landing-page/web/scripts/notify-indexnow.mjs`. Wired into the deploy workflow (Part 10), not run tonight.
- [ ] 09.7 **Thin-content guard check:** pages with too little content carry `noindex` and are excluded from the sitemap.

## Acceptance
- Every page in the sitemap returns 200 and has a canonical, title, description and at least one JSON-LD block that passes validation.
- `noindex` pages aren't in the sitemap; the sitemap has no `/_kit` or `/shortlist`.
- `llms.txt` lists every compare page with at least 3 facts each.
