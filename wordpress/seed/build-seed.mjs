#!/usr/bin/env node
// Builds wordpress/seed/posts.json and the featured-image cards for the 3 seed posts (spec 08.4).
// Posts 2 and 3 quote real numbers from the preview pipeline:
//   .overnight/previews/*.json  (per-library status, including failure reasons)
//   apps/previews/dist/manifest.json  (passing previews with measured facts)
// Re-run any time to refresh the numbers, then run ./wordpress/setup.sh to update WordPress.
//   node wordpress/seed/build-seed.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const SEED = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SEED, "../..");
const { SITE_NAME, SITE_TAGLINE } = await import(path.join(ROOT, "site.config.ts"));

const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return 0;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};
const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
const fmt = (n) => n.toLocaleString("en-GB");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---------------------------------------------------------------- data ----
const manifest = readJson(path.join(ROOT, "apps/previews/dist/manifest.json"));
const statusDir = path.join(ROOT, ".overnight/previews");
const progress = readJson(path.join(statusDir, "_progress.json"));

const items = [];
for (const [lib, L] of Object.entries(manifest.libraries)) {
  for (const [name, it] of Object.entries(L.items ?? {})) items.push({ lib, name, ...it });
}

const failures = [];
let attemptedLibs = 0;
for (const f of fs.readdirSync(statusDir)) {
  if (f.startsWith("_") || !f.endsWith(".json")) continue;
  const s = readJson(path.join(statusDir, f));
  const done = Object.values(s.items ?? {}).filter((it) => ["passed", "failed", "needs-override"].includes(it.status));
  if (done.length) attemptedLibs++;
  for (const it of done) if (it.status !== "passed") failures.push(String(it.reason ?? it.status));
}
// install / build / gate; anything else (e.g. "no component export") happens while generating pages, i.e. the build.
const stage = (r) => (/^(install|build|gate)\b/.exec(r)?.[1] ?? "build");
const byStage = {};
for (const r of failures) byStage[stage(r)] = (byStage[stage(r)] ?? 0) + 1;
const blank = failures.filter((r) => /blank/.test(r)).length;
const uncaughtList = failures.filter((r) => /uncaught error/.test(r));
const uncaught = uncaughtList.length;
const missingProps = uncaughtList.filter((r) => /Cannot read properties of undefined|is not iterable|Cannot convert undefined or null/.test(r)).length;
const missingProvider = uncaughtList.filter((r) => /must be used (within|inside)|Provider|No \w+ config found/i.test(r)).length;
const noFile = failures.filter((r) => /no component file/.test(r)).length;
const resolveFail = failures.filter((r) => /resolve|Can't resolve|failed to resolve/i.test(r)).length;
const nextOnly = failures.filter((r) => /next\//.test(r)).length;
const installFail = byStage.install ?? 0;

const passed = items.length;
const failed = failures.length;
const tried = passed + failed;
const libsWithPass = Object.values(manifest.libraries).filter((L) => Object.keys(L.items ?? {}).length).length;
const incr = items.map((i) => i.size?.incrementalGzipKB).filter((n) => typeof n === "number");
const total = items.map((i) => i.size?.totalGzipKB).filter((n) => typeof n === "number");
const under150 = incr.filter((n) => n < 150).length;
const files = items.map((i) => i.facts?.filesAdded).filter((n) => typeof n === "number");
const noPackages = items.filter((i) => (i.facts?.packages ?? []).length === 0).length;
const primCount = {};
for (const i of items) for (const p of i.facts?.primitives?.length ? i.facts.primitives : ["none"]) primCount[p] = (primCount[p] ?? 0) + 1;
const primRank = Object.entries(primCount).sort((a, b) => b[1] - a[1]);
const motion = items.filter((i) => (i.facts?.engines ?? []).includes("Motion")).length;

const dp = items.filter((i) => i.componentType === "date-picker");
const dpLibs = new Set(dp.map((i) => i.lib)).size;
const has = (i, e) => (i.facts?.engines ?? []).includes(e);
const dpRdp = dp.filter((i) => has(i, "react-day-picker"));
const dpIntl = dp.filter((i) => has(i, "@internationalized/date"));
const dpDateFns = dp.filter((i) => has(i, "date-fns"));
const dpCustom = dp.filter((i) => !has(i, "react-day-picker") && !has(i, "@internationalized/date"));
const medKB = (arr) => median(arr.map((i) => i.size?.incrementalGzipKB ?? 0));
const dpPrim = {};
for (const i of dp) for (const p of i.facts?.primitives?.length ? i.facts.primitives : ["none"]) dpPrim[p] = (dpPrim[p] ?? 0) + 1;
const dpIncr = dp.map((i) => i.size?.incrementalGzipKB ?? 0);
const dpSmall = [...dp].sort((a, b) => a.size.incrementalGzipKB - b.size.incrementalGzipKB);
const dpFiles = dp.map((i) => i.facts?.filesAdded ?? 0);
const libName = (i) => manifest.libraries[i.lib]?.credit?.library ?? i.lib;
const listLibs = (arr, n = 4) => [...new Set(arr.map(libName))].slice(0, n).join(", ");

const numbers = {
  generatedAt: new Date().toISOString(),
  pipelineAt: progress.at,
  pipelineElapsedMin: progress.elapsedMin,
  attemptedLibs, libsWithPass, passed, failed, tried,
  byStage, blank, uncaught, noFile, resolveFail, nextOnly,
  medianIncrementalGzipKB: median(incr), medianTotalGzipKB: median(total), under150,
  medianFilesAdded: median(files), noPackages, primitives: primCount, motion,
  datePickers: dp.length, datePickerLibs: dpLibs,
};

// --------------------------------------------------------------- posts ----
const post1 = {
  slug: "how-we-build-live-previews-from-component-registries",
  title: "How we build live previews from component registries",
  date: "2026-11-28 09:00:00",
  category: "Engineering",
  excerpt: "Every preview on " + SITE_NAME + " is the library's real code, installed with the shadcn CLI into a clean project, built with Vite and checked in a real browser before it is shown.",
  meta: {
    _yoast_wpseo_title: "How we build live previews from component registries",
    _yoast_wpseo_metadesc: "Every preview is the library's own code, installed with the shadcn CLI, built with Vite and checked in a real browser in light, dark and phone views.",
    _videntic_seo_title: "How we build live component previews from registries",
    _videntic_meta_description: "We install each library's real components with the shadcn CLI, build them with Vite and test every preview in a browser before it goes on the site.",
    // The connector keeps only <link>/<meta>; the loader drops the canonical (ours is always the main site).
    _videntic_head_html: '<link rel="canonical" href="https://cms.example.com/blog/how-we-build-live-previews-from-component-registries/">\n<meta property="article:section" content="Engineering">\n<meta name="twitter:card" content="summary_large_image">',
    _videntic_json_ld: JSON.stringify({
      "@context": "https://schema.org",
      "@type": "TechArticle",
      headline: "How we build live previews from component registries",
      about: ["shadcn registry", "Vite", "Playwright"],
      proficiencyLevel: "Expert",
    }),
  },
  image: { file: "live-previews.png", alt: SITE_NAME + " card: How we build live previews from component registries" },
  content: `
<p>Screenshots lie a little. They show a component on its best day, at one width, in one theme, with no hint of what it took to get there. So every preview on ${esc(SITE_NAME)} is the real thing: the library's own source code, installed the way its docs tell you to, built, and rendered in a frame you can resize, switch to dark mode and click.</p>

<h2>Start from the registry, not the docs site</h2>
<p>Most modern React component libraries publish a <strong>shadcn registry</strong>: a JSON index of items, each with its files, its npm dependencies and the other registry items it relies on. That index is the contract we build from. Our ingest step reads every registry we know about, records each item's type (a date picker, a button, a hero block) and decides which items are worth previewing first.</p>
<p>We do not scrape demos off a docs site. If the registry says an item needs <code>react-day-picker</code> and two other items, that is exactly what gets installed, so the preview carries the same weight and the same quirks your project would.</p>

<h2>Install once, build many</h2>
<p>The first version of the pipeline created a fresh project for every single component. It worked, and it was slow. Now each library gets one project, cloned from a small template (React 19, Vite, Tailwind CSS v4 and the shadcn CLI). Inside it we:</p>
<ol>
  <li><strong>Install setup items first.</strong> Some libraries ship a base style or a <code>foundation</code> item that everything else assumes. Installing a component without it gives you something that builds and looks wrong.</li>
  <li><strong>Add every chosen item</strong> with <code>npx shadcn add</code>, exactly as a developer would.</li>
  <li><strong>Generate one small page per item</strong> that imports the component and renders it inside a neutral, theme-aware page.</li>
  <li><strong>Build all of them together</strong> as a multi-page Vite app. Shared code lands in hashed <code>vendor</code> and <code>styles</code> files, so the second preview from the same library only costs its own code.</li>
</ol>
<p>Four workers run side by side, one library each. Every library writes a status file as it goes, so a rerun skips finished work instead of starting over.</p>

<h2>Overrides for libraries that need setup</h2>
<p>A registry tells you what to install. It does not always tell you what to <em>wrap</em> it in. Some libraries need their own stylesheet in place of the default theme; others need a provider around the app. Each library can have a small override file with an extra CSS import, a provider component, extra packages or items to skip. When a library fails its first build, the pipeline reads its installation guide once, tries to infer the missing setup and retries. If that still fails, it is marked as needing a human override, with the symptom written down, and the night moves on.</p>

<h2>A bridge between the preview and the page</h2>
<p>Previews run in sandboxed iframes on a separate origin, so nothing a component does can touch the page around it. A tiny script inside each preview reports its content height (ignoring full-screen backdrops, which would otherwise make every dialog 100% tall), switches between light and dark mode on request, and can open overlays such as dialogs and popovers when you press "Open all". For registry libraries it can also apply your own theme variables, so you can see a component in your colours rather than the author's.</p>

<h2>A quality gate before anything is shown</h2>
<p>A preview that builds is not the same as a preview that works. Every page is opened in Chromium three times: desktop light, desktop dark and a 390px phone width. It has to:</p>
<ul>
  <li>render within 8 seconds,</li>
  <li>throw no uncaught errors,</li>
  <li>report at least 24px of content,</li>
  <li>not be blank (more than 2% of pixels differ from the background), and</li>
  <li>have its fonts and CSS loaded.</li>
</ul>
<p>Passing previews get light, dark and phone thumbnails. Failing ones are left out and logged with the reason, which is how we know, for example, that a blank render is a more common failure than a crash.</p>

<h2>Facts we measure, not facts we copy</h2>
<p>Because we build every preview ourselves, we can report what actually happened rather than what a README claims: which primitives the component sits on (Radix UI, Base UI, React Aria or none), which date or animation engines it pulls in, the npm packages and versions added beyond the base template, how many files land in your project, and the gzipped size of the code. Those are the numbers you see next to each preview, and they are what makes a side-by-side comparison fair.</p>
`,
};

const stageLine = Object.entries(byStage)
  .sort((a, b) => b[1] - a[1])
  .map(([s, n]) => `${n} at the ${s === "gate" ? "quality gate" : s + " step"}`)
  .join(", ");

const post2Title = `What ${fmt(tried)} component previews taught us about library setup`;
const post2 = {
  slug: "what-component-previews-taught-us-about-library-setup",
  title: post2Title,
  date: "2026-11-30 09:00:00",
  category: "Research",
  excerpt: `We tried to build ${fmt(tried)} live previews from ${attemptedLibs} component libraries. ${fmt(passed)} passed a browser quality gate; the failures say a lot about how libraries expect to be set up.`,
  meta: {
    _yoast_wpseo_title: post2Title,
    _yoast_wpseo_metadesc: `We built ${fmt(tried)} component previews from ${attemptedLibs} libraries. ${pct(passed, tried)}% passed a browser check. Here is what broke and what that says about setup.`,
    _videntic_schema_json: JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Article",
      headline: post2Title,
      articleSection: "Research",
    }),
  },
  image: { file: "previews-learned.png", alt: `${SITE_NAME} card: what ${fmt(tried)} component previews taught us` },
  content: `
<p>We pointed our preview pipeline at ${attemptedLibs} open-source component libraries and asked it to build ${fmt(tried)} previews: install each component with the library's own registry, build it, and open it in a real browser in light mode, dark mode and at phone width. <strong>${fmt(passed)} passed (${pct(passed, tried)}%) and ${fmt(failed)} did not.</strong> ${libsWithPass} libraries have at least one working preview so far.</p>
<p>These numbers come straight from the pipeline's logs on ${new Date(progress.at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}, while the run that builds this site was still going, so they will grow. The patterns in the failures were already clear.</p>

<h2>Where previews fail</h2>
<p>Of the ${fmt(failed)} failures, ${stageLine.replace(/^(\d+) at/, "$1 happened at")}. That split matters: an install failure is the registry and the CLI disagreeing, a build failure is a missing file or import, and a gate failure is code that compiled and still did not work.</p>
<ul>
  <li><strong>Blank renders (${blank}).</strong> ${blank >= uncaught ? "The most common symptom at the gate. " : ""}The component mounted, threw nothing and drew nothing visible. Typical causes are a parent it never got (a provider or a sized container), a stylesheet that defines its colours, or content that only appears after a click or a scroll.</li>
  <li><strong>Uncaught errors (${uncaught}).</strong> ${missingProps} of these are the same mistake in different clothes: <code>Cannot read properties of undefined</code> on <code>.split</code>, <code>.length</code> or <code>.map</code>. The component expects data, such as a list of items or a string of text, that the author's demo page passes in and the component itself does not default. ${missingProvider ? `Another ${missingProvider} ${missingProvider === 1 ? "needs" : "need"} a provider that the docs page wraps around it.` : ""}</li>
  <li><strong>Install failures (${installFail}).</strong> The shadcn CLI could not resolve an item or its dependencies. Often the registry points at a version or a file that has moved${noFile ? `, and in ${noFile} cases the item installed but contained no component file at all` : ""}.</li>
  <li><strong>Build failures (${byStage.build ?? 0}).</strong> ${resolveFail ? `${resolveFail} were imports that could not be resolved` : "Mostly imports that could not be resolved"}${nextOnly ? `, including components that import from <code>next/</code> and only work inside a Next.js app` : ""}.</li>
</ul>

<h2>Lesson 1: "copy and paste" still has setup</h2>
<p>The registry model promises that you copy a component into your project and own it. That is true, but many libraries also assume a base layer: their own CSS variables, a font, a utility class or a foundation item. Install one component without it and you get something that builds and looks broken. Libraries that publish a clear setup item, or say in one line which stylesheet to import, were the easiest to preview, and they will be the easiest for you to adopt.</p>

<h2>Lesson 2: demos hide dependencies</h2>
<p>A component that looks self-contained on a docs site may lean on things the docs page provides: a provider high in the tree, a global stylesheet, a fixed container size, sample data. When we render it alone, those assumptions show up as blank frames and context errors. If you are evaluating a library, try a component in an empty page before you commit to it.</p>

<h2>Lesson 3: size is mostly shared code</h2>
<p>Across the previews that passed, a whole preview page, including the framework and the library's shared code, has a median size of <strong>${numbers.medianTotalGzipKB} KB gzipped</strong>. The median extra cost of a component on top of that shared code is <strong>${numbers.medianIncrementalGzipKB} KB</strong>. ${pct(under150, incr.length)}% of components add less than 150 KB. In other words, shared code dominates; the component itself is usually small. ${noPackages} of the ${fmt(passed)} passing components add no npm packages at all, and the median component adds ${numbers.medianFilesAdded} files to your project.</p>

<h2>Lesson 4: most components are not built on primitives</h2>
<p>It is easy to assume every component sits on Radix UI or a similar headless layer. Among the ${fmt(passed)} passing previews, ${fmt(primCount.none ?? 0)} use no primitive library at all. Many of those are visual pieces (text effects, backgrounds, animated icons) that need no focus management. Of the rest: ${primRank
    .filter(([p]) => p !== "none")
    .slice(0, 4)
    .map(([p, n]) => `${p} ${n}`)
    .join(", ")}. ${motion} use Motion for animation. For interactive components such as menus, dialogs and date pickers, the primitive tells you a lot about keyboard and screen reader support, so check it before you adopt one.</p>

<h2>What we do about it</h2>
<p>Every failure is logged with its symptom. Libraries that need a stylesheet or a provider get a small override file, and the pipeline retries once on its own after reading the library's installation guide. Anything that still fails stays off the site rather than showing you a broken preview. If your library is on that list, the fix is usually one line in its docs: say what to import, and what to wrap your app in.</p>
`,
};

const kb = (i) => `${i.size.incrementalGzipKB} KB`;
const post3 = {
  slug: "date-pickers-compared-whats-actually-different",
  title: "Date pickers compared: what's actually different",
  date: "2026-11-29 09:00:00",
  category: "Comparisons",
  excerpt: `We built ${dp.length} date pickers from ${dpLibs} libraries and measured what each one installs. They look alike; underneath they split into a few distinct designs.`,
  meta: {
    // Yoast template variables are resolved by the site's loader, then capped at 60 characters.
    _yoast_wpseo_title: "Date pickers compared: what's actually different %%sep%% %%sitename%%",
    _yoast_wpseo_metadesc: `${dp.length} live date pickers from ${dpLibs} libraries, compared by engine, primitives, bundle size and files added. Same calendar look, very different code.`,
  },
  image: { file: "date-pickers.png", alt: `${SITE_NAME} card: date pickers compared` },
  content: `
<p>Open a dozen date pickers side by side and they look like the same component: a field, a popover, a month grid. We built <strong>${dp.length} date pickers from ${dpLibs === dp.length ? `${dpLibs} libraries, one from each` : `${dpLibs} libraries`}</strong>, installed each with its own registry and measured what it adds to a project. Underneath the familiar calendar there are a few genuinely different designs, and they matter more than the styling.</p>

<h2>1. The calendar engine</h2>
<p>The biggest difference is who does the date maths and draws the grid.</p>
<ul>
  <li><strong>react-day-picker (${dpRdp.length} of ${dp.length}).</strong> The engine behind shadcn's own calendar, and the most common calendar library here (${listLibs(dpRdp)} and others). You get a mature grid with single, range and multiple selection; restyling it means styling its class names. Median extra size: ${medKB(dpRdp)} KB.</li>
  <li><strong>@internationalized/date (${dpIntl.length}).</strong> The React Aria approach${dpIntl.length ? ` (${listLibs(dpIntl)})` : ""}. Dates are calendar-aware objects rather than JavaScript <code>Date</code>s, which handles time zones and non-Gregorian calendars properly. Median extra size: ${medKB(dpIntl)} KB.</li>
  <li><strong>Their own logic, or the native input (${dpCustom.length}).</strong> ${listLibs(dpCustom)} and others ship their own calendar code or build on the browser's native date input. This group is the most varied, from a few lines around <code>&lt;input type="date"&gt;</code> to a complete design-system calendar, so check keyboard and screen reader support yourself. Median extra size: ${medKB(dpCustom)} KB.</li>
</ul>
<p>${dpDateFns.length} of the ${dp.length} also pull in <code>date-fns</code> for formatting and parsing.</p>

<h2>2. The primitive underneath the popover</h2>
<p>The popover, focus trap and keyboard handling come from a headless library: ${Object.entries(dpPrim)
    .sort((a, b) => b[1] - a[1])
    .map(([p, n]) => `${p === "none" ? "none at all" : p} in ${n}`)
    .join(", ")}. Pick a date picker whose primitive matches the rest of your components and you avoid two focus systems fighting on the same page.</p>

<h2>3. Size: from almost nothing to a small app</h2>
<p>Measured as the extra gzipped code a date picker adds on top of the shared React and library code, the median is <strong>${median(dpIncr)} KB</strong>. The smallest add ${dpSmall
    .slice(0, 3)
    .map((i) => `${kb(i)} (${esc(libName(i))})`)
    .join(", ")}; the largest add ${dpSmall
    .slice(-3)
    .reverse()
    .map((i) => `${kb(i)} (${esc(libName(i))})`)
    .join(", ")}. What the heaviest bring along: ${dpSmall
    .slice(-3)
    .reverse()
    .map((i) => `${esc(libName(i))} (${(i.facts?.engines ?? []).length ? i.facts.engines.join(" and ") : "no date or animation engine"}; ${(i.facts?.packages ?? []).length} npm packages, ${i.facts?.filesAdded ?? 0} files)`)
    .join("; ")}.</p>

<h2>4. How much code you take on</h2>
<p>With registry components, the code becomes yours. The median date picker drops <strong>${median(dpFiles)} files</strong> into your project, but the range runs from ${Math.min(...dpFiles)} to ${Math.max(...dpFiles)}. A single file is easy to read and adapt; dozens of files mean you are adopting a slice of someone's design system.</p>

<h2>How to choose</h2>
<ul>
  <li><strong>Already on shadcn/ui?</strong> A react-day-picker variant will feel native and stay small.</li>
  <li><strong>Time zones, other calendars or strict accessibility?</strong> Look at the React Aria and @internationalized/date builds.</li>
  <li><strong>Need one date of birth field?</strong> A native-input design may be all you need.</li>
</ul>
<p>The live previews on our date picker comparison page are the real components, so try the keyboard, switch to dark mode and narrow the frame before you decide.</p>
`,
};

// --------------------------------------------------------------- cards ----
const require = createRequire(path.join(ROOT, "apps/previews/package.json"));
const sharp = require("sharp");

function wrap(text, max) {
  const words = text.split(/\s+/);
  const lines = [""];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if ((cur + " " + w).trim().length > max) lines.push(w);
    else lines[lines.length - 1] = (cur + " " + w).trim();
  }
  return lines;
}

async function card({ file }, title, label, accent) {
  const lines = wrap(title, 26).slice(0, 4);
  const startY = 330 - (lines.length - 1) * 38;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b0d12"/><stop offset="1" stop-color="#161a23"/></linearGradient></defs>
  <rect width="1200" height="630" fill="url(#g)"/>
  <g opacity="0.16" fill="none" stroke="${accent}" stroke-width="2">
    <rect x="760" y="120" width="340" height="200" rx="18"/><rect x="800" y="250" width="340" height="200" rx="18"/><rect x="840" y="380" width="300" height="160" rx="18"/>
  </g>
  <rect x="80" y="80" width="14" height="14" rx="3" fill="${accent}"/>
  <text x="106" y="94" font-family="Helvetica, Arial, sans-serif" font-size="26" font-weight="700" fill="#f5f6f8">${esc(SITE_NAME)}</text>
  <text x="80" y="${startY - 70}" font-family="Helvetica, Arial, sans-serif" font-size="24" font-weight="600" letter-spacing="3" fill="${accent}">${esc(label.toUpperCase())}</text>
  ${lines.map((l, i) => `<text x="80" y="${startY + i * 76}" font-family="Helvetica, Arial, sans-serif" font-size="64" font-weight="700" fill="#ffffff">${esc(l)}</text>`).join("\n  ")}
  <text x="80" y="560" font-family="Helvetica, Arial, sans-serif" font-size="24" fill="#9aa3b2">${esc(SITE_TAGLINE)}</text>
</svg>`;
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(path.join(SEED, "images", file));
}

fs.mkdirSync(path.join(SEED, "images"), { recursive: true });
await card(post1.image, post1.title, post1.category, "#7c9cff");
await card(post2.image, post2.title, post2.category, "#4fd1a5");
await card(post3.image, post3.title, post3.category, "#ffb454");
// Card for the 4th post, which publish-test-post.mjs uploads over REST the way Videntic does.
await card({ file: "copy-paste-or-npm.png" }, "Copy and paste or npm install?", "Guides", "#f78fb3");

const posts = [post1, post2, post3].map((p) => ({ ...p, content: p.content.trim() + "\n" }));
fs.writeFileSync(path.join(SEED, "posts.json"), JSON.stringify({ numbers, posts }, null, 2) + "\n");
console.log(`seed: ${posts.length} posts; ${fmt(passed)} passed / ${fmt(tried)} tried from ${attemptedLibs} libraries; ${dp.length} date pickers`);
