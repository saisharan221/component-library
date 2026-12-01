# Copy notes

## Blog seed posts (Part 08.4 / 08.7), written 2026-12-01 by the WordPress subagent

All generated; review before launch. Source of truth: `wordpress/seed/build-seed.mjs` (posts 1–3) and `wordpress/publish-test-post.mjs` (post 4). Numbers in posts 2 and 3 are computed from `.overnight/previews/*.json` and `apps/previews/dist/manifest.json` when the script runs. Rerun `node wordpress/seed/build-seed.mjs && ./wordpress/setup.sh` after the preview run finishes to update them.

| Slug | Title | Category | SEO fields |
|---|---|---|---|
| `how-we-build-live-previews-from-component-registries` | How we build live previews from component registries | Engineering | Videntic title/description, Yoast title/description, `_videntic_head_html` (includes a canonical, to prove the loader drops it), `_videntic_json_ld` (TechArticle) |
| `what-component-previews-taught-us-about-library-setup` | What {N} component previews taught us about library setup (N = 1,176 at last run) | Research | Yoast title/description, `_videntic_schema_json` (Article) |
| `date-pickers-compared-whats-actually-different` | Date pickers compared: what's actually different | Comparisons | Yoast title with `%%sep%% %%sitename%%` (proves var resolution and the 60-char cap), Yoast description |
| `copy-paste-or-npm-install-how-component-libraries-ship` | Copy and paste or npm install? How component libraries ship code | Guides | Published over REST as the `videntic` user: Videntic title (80 chars, capped to 59), Videntic and Yoast descriptions, `_videntic_schema_json` |

- Featured images are generated cards (`wordpress/seed/images/*.png`, 1200×630) showing SITE_NAME, the category and the title, with the tagline from `site.config.ts`.
- Post 2's claims were checked against the failure reasons in the status files. For example, most uncaught errors are `Cannot read properties of undefined` (missing props), and most passing previews use no primitive library.
- Post 3 links to "our date picker comparison page" in prose only, with no URL. Add a link to `/compare/date-picker` once the page exists.

## Site copy (orchestrator, Dec 1 night)
Written tonight, to be improved by Videntic. All live in `apps/site/src/`.
- **Landing** (`components/landing/*`, rewritten Dec 1 morning): hero eyebrow "{N} live previews", headline "Every component, compared side by side.", sub-line "Live previews from {N} libraries. Free, no signup.", buttons "Compare date pickers" / "Browse all"; strip "Previews from"; stage "Same component. Different libraries." / "All {N} date pickers"; explorer "Pick a component." / "All {N} comparisons" / "{N} compared live"; bento "Built for choosing." with cells "Light, dark and phone" ("Every preview, checked all three ways."), "Isolated by design" ("Each library runs in its own sandbox. Styles never collide."), "Credited on every copy" ("Library, author and licence travel with the code."), "Shortlist and share" ("Star a few. Send one link."), "Measured, not marketed" ("What each one is built on, how many files and packages it adds, and its size."); AI section "Works with your AI." ("Copy any component as a ready prompt for Claude or Cursor, with the source and its credit.", buttons "Find a component" / "llms.txt"); "The libraries."; "Questions."; closing "Pick your next component in a minute." with "Start comparing" / "Browse libraries".
- **FAQ** (`content/faq.ts`): 10 Q&As, also emitted as FAQPage JSON-LD.
- **About** (`pages/about/index.astro`): "The place where all components meet." plus 3 short paragraphs.
- **Methodology** (`pages/about/methodology.astro`): inclusion, build, measurements, ordering, licence policy, "what we checked".
- **Opt-out** (`pages/about/opt-out.astro`).
- **Generated sentences:** compare "About this comparison" lines (`lib/compare.ts` aboutLines), library fact sentence, component "About" fallback, llms.txt (`lib/llms.ts`).
- **Credit header** on copied code (`lib/credit.ts`) and "Copy for Claude" prompt (`components/islands/ComponentActions.tsx`).
