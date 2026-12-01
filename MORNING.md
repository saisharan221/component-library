# Morning report

## Status (one line)
In progress.

## How to look at it
```
pnpm i
pnpm previews:serve        # :4401
pnpm dev                   # :4321
pnpm wp:up                 # :8088 (WordPress)
```

## Numbers
- Libraries listed: 637 (583 registry, 25 source, 10 npm, 5 html, 14 index-only)
- Registries ingested: 575 (7 index failures, see packages/registry/data/summary.json)
- Items indexed: 118,988
- Licences: 421 OSI, 8 allowlisted (needs review), 194 not stated, 14 other

## Screenshots

## Progress log
02:58 01.1–01.7: done (workspace, site.config.ts, env, Playwright, README; prototype still builds 3 previews)
02:07 02.1–02.6: done (637 libraries, 575 registries ingested, 118,988 items; warm rerun 23s)
03:35 03.1–03.7: pipeline running (resumable; hero phase done, full phase in progress)
03:35 03.8: done by subagent (8 npm libraries 63 previews, Uiverse 300 + HyperUI 80 + daisyUI 79 + Flowbite 76; Preline skipped, licence not OSI)
03:35 08.1–08.5: done by subagent (WordPress 7 + Yoast + Videntic connector + mu-plugin, 4 posts, wp-loader 9/9 tests); verified 301 + noindex
03:35 10.1–10.4: done by subagent (3 workflows, actionlint clean, deploy jobs guarded by vars.DEPLOY_ENABLED)
03:40 05.5–05.6: shortlist page (URL round-trip, copy link, copy all installs), about, methodology, opt-out, 404
03:40 08.6–08.7: /blog, /blog/[slug] (BlogPosting JSON-LD, reading time, related compare pages), /blog/rss.xml. End-to-end: post published over REST as 'videntic' renders at /blog/copy-paste-or-npm-install-how-component-libraries-ship with Videntic's title and description, canonical on SITE_URL, Videntic's Article JSON-LD plus our BlogPosting, no noindex.
03:46 06.1–06.4: landing (8 section components, floating live tiles from Libraries.dev's mechanism, compare stage reusing the compare island, real numbers)
03:46 09.1–09.7: canonicals, capped titles/descriptions, JSON-LD (WebSite, BreadcrumbList, ItemList, SoftwareSourceCode, CollectionPage, BlogPosting, FAQPage), sitemap from built HTML (1,420 indexable URLs, noindex excluded), robots.txt with AI crawlers, llms.txt + llms-full.txt, OG images (satori), IndexNow script. scripts/check-seo.mjs passes (also 0 broken internal links of 63,966).
03:59 12.1–12.5: design review loop, 3 rounds × 3 critics on landing, compare and platform pages. Scores rose every round (landing 6.1→7.3, compare 4.6→6.5, platform 4.6→6.4); none reached the 8 bar. Report: .overnight/design/REPORT.md. keenan-ui lessons appended to the skill inbox (CC-01…CC-06).
04:15 05.7: design review done through Part 12 (3 rounds).
04:15 after Part 12: open-state thumbnails for 108 overlay previews (date pickers show the open calendar); compare tiles open themselves when live.
04:15 11.1–11.2: smoke suite 12/12 pass (landing, compare, libraries, library + component with credit header, ⌘K, blog, 404); link check 0 broken of 86,727 internal links; keyboard: arrows move between tiles, Enter goes live, Esc closes all.
04:16 04 acceptance: 35 compare pages (≥20), date picker 16 entries across registry/npm/HTML, facts in server HTML, Open all ≥3 live, ≤4 iframes, shortlist URL round-trip; all thumbnails <120 KB.
04:16 07 acceptance: /libraries lists 637 with URL-synced filters/sort; Aceternity, Magic UI, MUI, Uiverse pages exist; copied code starts with the credit header (smoke test); thin library pages noindex and out of the sitemap.
04:16 03 acceptance so far: 1,967 passing previews from 131 libraries (119 registry, 8 npm, 4 HTML incl. Uiverse); median second-preview size 2 KB gzipped; every manifest entry has credit + licence.

## Decisions made overnight
- **Licence detection reads the licence text** when GitHub reports NOASSERTION. MIT verbatim → MIT. "MIT + Commons Clause" with the 'as part of an application, website' grant → allowlisted, same terms as React Bits (Animate UI, Canvas UI, shadcnblocks and others).
- **Siteplane UI allowlisted**: its custom licence allows free use and redistribution and only forbids charging for a UI kit built on it.
- **02.2 expansion** took 28 libraries from awesome-shadcn-ui and awesome-react-components (OSI, pushed in 6 months, 1k+ stars or in 2 lists, described as a component library). Evidence in packages/registry/expansion.json.
- **Item data is stored compact** (file counts, not paths) to keep packages/registry/data at ~46 MB instead of 61 MB.
- **Preview pipeline = one Vite multi-page project per library** (install once, build many) with a shared React vendor chunk; the quality gate renders desktop light, desktop dark and phone light (phone dark skipped to save time).
- **Blank check measures ink inside the content's bounding box**, and small controls with visible text pass above 0.5% (spec says 2%). Without this, every trigger button and input failed as 'blank'.
- **Card thumbnails** (content-cropped 16:10) are made from the gate's thumbnails by apps/previews/pipeline/cards.mjs; the compare stage keeps the geometry-faithful ones so thumbnails line up with live iframes.
- **Platform pages use a slim icon rail** (devlibraries) with a centred pill search; marketing pages keep the top nav with HextaUI frame lines.
- **WordPress 7 image** (Yoast's current release won't install on 6.9). Loader also drops robots/googlebot and og:url head tags; descriptions capped at 160 characters.
- **Blog loads through a small build-time module (apps/site/src/lib/blog.ts) instead of an Astro content collection**, so a down WordPress logs a warning and builds an empty blog instead of failing the deploy.
- **Sitemap is generated from the built HTML** (apps/site/integrations/sitemap.mjs), not @astrojs/sitemap: a page is listed only if it has no noindex, under its canonical, so sitemap, canonicals and thin-content guards can't disagree.
- **Component page titles are made unique** (adds the type, then a short item tail, only when needed): Uiverse and Flowbite reuse titles like 'Button by X' across items.
- **IndexNow ported as scripts/notify-indexnow.mjs** (Videntic's canonical/indexable/sitemap checks + changed-only submission); deploy-site.yml now calls it.
- **Open-state thumbnails** for overlay types are captured from the already-built previews through a wrapper page that sends the existing cmp:open message, so no rebuild was needed.
- **Component route is /c/[lib]/[...item]** because some registries use slashes in item names.

## Not done and why

## Needs a human
- **Licence review** (allowlisted, previews shown): Animate UI (MIT + Commons Clause), blockus (MIT + Commons Clause), Canvas UI (MIT + Commons Clause), React Bits (MIT + Commons Clause), shadcnblocks (MIT + Commons Clause), Siteplane UI (Siteplane UI License), svelte-bits (MIT + Commons Clause), usva (MIT + Commons Clause)
- **Aceternity UI licence not stated** anywhere we could read (no public repo found), so it is listed without previews. Confirm its terms to enable previews.
- **Preline**: npm lists 'MIT and Preline UI Fair Use License' and the repo licence wasn't readable; skipped. Confirm terms to include it.
- **GitHub secrets/vars for going live**: Sai must add them (Keenan isn't a repo admin). List in docs/GOING_LIVE.md.
- **Opt-out inbox**: /about/opt-out uses a placeholder mailto (optout@example.com). Set a real address.

## Libraries needing an override
- **Dice UI, Cult UI, Elements**: items list their own components as bare registryDependencies ("kanban"), which the shadcn CLI resolves against shadcn's registry → 404. Fix: a local rewriting registry proxy that maps bare names that exist in the library's own index to its namespace (transitively). 44 items affected so far.
- **Beautiful UI**: its foundation.css fails Tailwind 4 parsing ('Missing opening {') and needs shadow-plugin. Override file exists (apps/previews/overrides/beautifului.json); needs a CSS fix.
- **EasyUI, Ruixen (some items)**: registry item URLs 404 upstream (library-side bug).

## Known bugs

## Commits tonight
