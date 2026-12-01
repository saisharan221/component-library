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

## Decisions made overnight
- **Licence detection reads the licence text** when GitHub reports NOASSERTION. MIT verbatim → MIT. "MIT + Commons Clause" with the 'as part of an application, website' grant → allowlisted, same terms as React Bits (Animate UI, Canvas UI, shadcnblocks and others).
- **Siteplane UI allowlisted**: its custom licence allows free use and redistribution and only forbids charging for a UI kit built on it.
- **02.2 expansion** took 28 libraries from awesome-shadcn-ui and awesome-react-components (OSI, pushed in 6 months, 1k+ stars or in 2 lists, described as a component library). Evidence in packages/registry/expansion.json.
- **Item data is stored compact** (file counts, not paths) to keep packages/registry/data at ~46 MB instead of 61 MB.

## Not done and why

## Needs a human
- **Licence review** (allowlisted, previews shown): Animate UI (MIT + Commons Clause), blockus (MIT + Commons Clause), Canvas UI (MIT + Commons Clause), React Bits (MIT + Commons Clause), shadcnblocks (MIT + Commons Clause), Siteplane UI (Siteplane UI License), svelte-bits (MIT + Commons Clause), usva (MIT + Commons Clause)
- **Aceternity UI licence not stated** anywhere we could read (no public repo found), so it is listed without previews. Confirm its terms to enable previews.

## Libraries needing an override

## Known bugs

## Commits tonight
