# Component library of libraries: plan (Customer Zero Cup)

Researched Nov 30 to Dec 1, 2026. Version 3, revised after four rounds of critique by five personas (see "Review log" at the end).

## Positioning
> **Every component, compared side by side across libraries. Free, no signup.**

- **Hero feature: compare pages.** For example, *"Date picker: 10 libraries, live, side by side"*. You click through real, working components, shortlist two or three, share the link with your team, then copy or install the winner.
- **Who it's for:** frontend developers, designers, and builders coding with AI who are picking a component today.
- **Why us and not 21st.dev:** 21st.dev is a marketplace of single community components. It has 2 free copies a day, install needs an API key, and it has no comparison. We compare **libraries'** components side by side, for free, with credit to the authors.

## Why there's a gap (checked on X and the web)

**Demand on X:**
- "List of UI libraries" threads are among the most bookmarked dev posts: 42K and 15K views, plus 40-link threads ("I give Claude component libraries … and it assembles the UI").
- "Best UI library for Claude" posts reach 22K to 120K views.
- These are impressions, not visits. They show interest in the topic.

**Existing sites, each checked by hand (Dec 1):**

| Site | What a visitor gets | Compare? |
|---|---|---|
| devlibraries.com | 13K components from 109 libraries, imported automatically. Variants pad the counts, some descriptions are in Portuguese or cut off, there's no paging past 120, and no owner or submit page. **Has a free MCP server** (`mcp.devlibraries.com`) with one-click setup for Claude, Codex, Hermes, OpenCode, Cursor, T3 Code and Gemini, so being "AI-ready" is table stakes, not our edge. | No |
| 21st.dev | Community single components. 2 copies a day free, install needs an API key. Feed is "reshuffled daily". | No |
| componentlibraries.com | Cards per library, filters at the library level | Library level only, no live components |
| shadcn Registry Directory | List of registries | No |
| allshadcn, shadcn.io/awesome, gists | Link lists | No |

**We found no site that shows the same component type from several libraries, live, on one page.** Before launch, add a short "what we checked" note to the methodology page.

## What ships in December (cut to the core)
1. **6 compare pages** chosen by search demand: date picker, data table, combobox, dialog, toast, command menu. Each has 6–10 entries.
2. **About 10 shadcn-registry libraries** at launch. Each library's licence is checked and dated ("licence checked Dec X").
3. **How live previews work** (de-risked):
   - Registry items publish their full source in their JSON (shadcn's `loadRegistryItem` API).
   - At build time we install each pinned version into our own app and render it **in that library's own default styling**, isolated per library.
   - No third-party code is fetched at request time.
   - **This is proven by the Dec 4–6 prototype before anything else is built.**
4. **"Try in my theme"** is a separate, clearly labelled toggle on compare pages (off by default). It never changes what's copied, and a library is never shown restyled under its name without the toggle being visible.
5. **Component pages:**
   - All text is server-rendered so search engines can index it: description, props summary, install command, pinned version, licence, author.
   - Live preview, code, and `npx shadcn add …` with no API key.
6. **Copied code carries credit:** every copy (including "copy for Claude/Cursor") starts with a header comment naming the library, author, licence and source URL.
7. **Shareable shortlists:** pick 2–3 entries on a compare page and the URL keeps your choice. You send it in Slack, a teammate opens the same view. No account needed. This is the reason to come back and to share.
8. **Claim or opt out from day one:** a simple form (no account) lets authors correct details or remove their entries. We commit to a 48-hour response.

**After the contest (Jan 15+):**
- Optional free account to save components and sync collections.
- Suggest-a-library.
- More compare pages.
- MCP server.

## Fairness and credit (published as a methodology page before the first launch)
- **Inclusion:** an OSI licence clearly stated, a public registry, updated within 12 months, and a working build of the pinned version.
- **Ordering:** alphabetical by default, with sorts for stars, last update and bundle size. We never rank by taste or promotion, and featuring never depends on resharing.
- **Credit on every view:** library, author, licence badge, and a link to the original (a plain `<a href>`, followed, no `nofollow`).
- **Authors are contacted before their entries go live:** they see a preview and can opt out.

## Accessibility
- **Compare grid:** arrow-key navigation, Enter to focus a preview, Esc to leave it, labelled tiles, visible focus.
- **Previews:** each library's own accessibility is shown as found. We note keyboard support we observed, not a score.
- **Theme toggle:** warns when contrast falls below WCAG AA.

## Build plan
| Dates | Ship |
|---|---|
| Dec 1–3 | Name and domain. Stack (Next.js, static with server rendering). Search Console, Bing, IndexNow, analytics, robots.txt allowing AI crawlers, llms.txt. Onboard in Videntic. **Send the judge the two rule questions.** |
| Dec 4–6 | **Prototype:** import 3 registries, build their date pickers from source, render them side by side. Go or no-go on live previews. |
| Dec 7–10 | Date-picker compare page (10 entries) and its component pages, shortlist URLs, credit headers, methodology page, claim/opt-out form. Contact authors. |
| Dec 11 | **First launch, the date-picker page alone:** "Every shadcn date picker, live, side by side. Free." X, r/reactjs, r/shadcn, design X. |
| Dec 11–20 | The other 5 compare pages, "try in my theme" toggle. Submit each page for indexing as it ships. |
| Dec 21–31 | Show HN and Product Hunt (date depends on the judge's answers). Ask authors who opted in to link their entry from their docs or README. Fixes and performance. |
| Jan 1–14 | Pens down. Fixes only. Anything else happens only if the judge explicitly allows it, e.g. posts scheduled before Jan 1. |

## Traffic in January (realistic)
- **Indexed before Jan 1:** 6 compare pages plus about 60 component pages, all with server-rendered text, internal links and a sitemap. We confirm indexing in Search Console before Jan 1.
- **Links in place before Jan 1:** author links from docs and READMEs, the HN and Reddit threads, and shortlist URLs shared in teams.
- **AI answers:** the compare pages state citable facts ("which shadcn date pickers support range selection"), backed by the methodology page and llms.txt. Track in Videntic:
  - best shadcn date picker
  - react date picker comparison
  - compare shadcn component libraries
  - free alternative to 21st.dev
  - best UI library for Claude Code
- **Estimate:** a few hundred to about 1,500 sessions in Jan 1–14, mostly the tail of the December launches plus early search. The first launch's measured numbers (Dec 11–14) decide whether all 6 compare pages are worth building as planned.

## Questions for the judge (sent Dec 1–3, before building)
1. Do referral visits (library READMEs and docs, GitHub, HN threads) count as organic?
2. Are posts scheduled before Jan 1 and published Jan 1–14 allowed?
3. Are scheduled jobs running after Jan 1 (the nightly sync of stars and versions) "the site working"?

## Risks
- **Live previews:** decided by the Dec 4–6 prototype. If it fails, we pivot the hero to video captures of each component in use. Not just static screenshots.
- **21st.dev adds compare:** our edges are libraries rather than single snippets, free with no API key, honest credit, and designer-grade UX.
- **Quiet New Year week:** developer traffic returns after Jan 5.

## Review log (persona critique, Haiku subagents)
| Round | What was tested | Scores (builder / design-systems / maintainer / HN / judge) | Main lesson |
|---|---|---|---|
| 1 | Registry of catalogs for generative UI | 4 / 3 / 3 / 3 / 3 | Audience too niche; directories don't get shared |
| 2 | "Tested with Claude" benchmark of libraries | 4 / 3 / 4 / 4 / 4 | Thin method, and 21st.dev already runs a Design System Bench |
| 3 | Full library-of-libraries plan, version 1 | 4 / 4 / 4 / 4 / 3 | Launch on compare pages early, cut scope, credit rules |
| 4 | Plan version 2 | 4 / 4 / 4 / 5 / 4 | Prove live previews, don't restyle libraries by default, credit in copied code, shareable shortlists, server-rendered text, judge rulings |

**Remaining objections need evidence, not more writing:** a working prototype (Dec 4–6), the judge's answers, and measured numbers from the first launch. Run the critics again once those exist.
