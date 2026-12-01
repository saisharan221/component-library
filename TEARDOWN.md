# How competitors render component previews (teardown, Dec 1, 2026)

Gathered from response headers, network requests in a real browser, and their public preview files.

## devlibraries.com
| Layer | What they use |
|---|---|
| Site | Single-page app built with Vite (`/assets/index-*.js`), behind **Cloudflare**. Bot protection: curl gets HTTP 406. robots.txt mentions `/server.php`, `/api`, `/oauth`, `/bookmarks`, `?mcp-authorize=`, which suggests a PHP backend, accounts and MCP OAuth. |
| Accounts | Google sign-in (`accounts.google.com/gsi`), Cloudflare Turnstile |
| Analytics | PostHog (EU) |
| Preview host | A separate origin, **`ddl.parallelcanvas.app`**, a self-hosted **Caddy** server (`/srv/ddl`). Code comments are in Portuguese. It's spun out of their own product, "Parallel Canvas" (`apps/server/src/canvas/design.ts`). |
| How previews work | **One prebuilt static preview app per library**, at `/previews/{lib}/`. It contains `index.html`, a shared `tw.css`, components under `/c/…`, assets under `/a/…`, and a `manifest.json` listing each component and its variants (e.g. `accordion → accordion-demo, accordion-basic…`). The site embeds `https://ddl.parallelcanvas.app/lib/{lib}/index.html?c={component}` in an **iframe**. |
| The trick | A **service worker** (`/sw.js`, registered through a hidden `sw.html` iframe) maps `/lib/{lib}/…` to that library's folder, so each library thinks it owns the root. It also injects scripts: hide scrollbars, wait for fonts and images, finish entrance animations, send `ddl:live` to the parent, and pass the cursor to the site's custom cursor. It forces `no-store` so libraries don't inherit each other's CSS. Fallbacks: a silent .wav for audio, a placeholder SVG for missing images, shadcn's public images. |
| Theme | The preview reads the `<html>` class (dark/light) and swaps themes with a View Transitions circle reveal synced to the site |
| Thumbnails | Static images (`/parallel/ddl/brands/*.png`, `/assets/*.webp`) |
| MCP | Free at `mcp.devlibraries.com/mcp`, with one-click setup for Claude, Codex, Hermes, OpenCode, Cursor, T3 Code and Gemini |

## 21st.dev
| Layer | What they use |
|---|---|
| Site | **Next.js on Vercel** |
| Accounts | **Clerk** (`clerk.21st.dev`) |
| Analytics and ads | Google Analytics/Tag Manager, Twitter and Facebook pixels, Tolt (affiliate). An AWS ECS endpoint for some API. |
| Preview host | **`cdn.21st.dev`**, Cloudflare in front of object storage. Files get `cache-control: public, max-age=31536000, immutable`. |
| How previews work | **Each component is built into one self-contained HTML file** (~370 KB, with React, the component and Tailwind CSS inlined), produced by a **Vite + React + TS** template. Path pattern: `/{author}/{component}/default/bundle.{timestamp}-{uuid}.html`. The page embeds it in an **iframe with no `sandbox` attribute**. |
| Theme | `?theme=` query param sets a class on `<html>` before render |
| Thumbnails | `preview.{timestamp}.webp/png` per component, resized by Cloudflare Image Resizing (`/cdn-cgi/image/…`) |
| Assets | User images uploaded through UploadThing (`*.ufs.sh`) and mirrored to `cdn.21st.dev/assets/mirror/…` |

## Others
- **ui.shadcn.com:** Next.js on Vercel. Small examples render **inline** in the docs page. **Blocks** render in same-origin iframes (`/view/new-york-v4/dashboard-01`), served by the same Next app.
- **magicui.design:** Next.js on Vercel. Previews render **inline** (no iframes). That only works because it's one library with one style.
- **component.gallery:** Astro on Cloudflare. **Static screenshots only** (`/_astro/*.webp`), no live components.
- **uiverse.io:** Cloudflare, bot-protected. Previews are plain HTML/CSS snippets.

## What this means for us
- **Mixing several libraries on one page requires isolation.** Their CSS and Tailwind configs collide, which is why both multi-library sites use iframes on a separate origin. shadcn and Magic UI can render inline only because each is one library.
- **Two proven patterns:**
  1. **Per-component bundle** (21st.dev): each component becomes one static HTML file on a CDN. Simple, cacheable, each tile fully isolated. Best fit for **compare pages**, where every tile is a different library.
  2. **Per-library preview app** (devlibraries): one built app per library, with the component chosen by a query param. Smaller total size and shared CSS, but more machinery (service worker, path remapping).
- **Recommendation: pattern 1, made safer.**
  - **Build:** `registry.json` → generate a tiny entry per component → Vite with a single-file plugin → `bundle.html`.
  - **Host:** previews on a **separate origin** (e.g. a `previews.` subdomain on Cloudflare Pages or R2, free), with `<iframe sandbox="allow-scripts">` (21st.dev doesn't sandbox).
  - **Theme:** passed in via a `?theme=` query param or postMessage of CSS variables, for the "try in my theme" toggle.
  - **Thumbnails:** taken with Playwright at build time.
  - **Site:** Next.js or Astro on Vercel or Cloudflare (free).
- **Cost:** all within free tiers.
