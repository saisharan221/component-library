// 03.8 html adapter: static HTML previews, no React. One compiled stylesheet (and at most one
// vendor script) per library under dist/<slug>/assets/, one small HTML page per item.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { bridgeScript, DIST, gateAndRecord, HEAD, log, safeName, TW, WORK } from "../common.mjs";
import * as sources from "./sources.mjs";

const exec = promisify(execFile);
const REPOS = path.join(WORK, "repos");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

// Licences verified from each repo's LICENSE file at the cloned commit (see LIBS[].licence).
export const LIBS = {
  uiverse: {
    repo: "galaxy",
    extract: (r) => sources.uiverse(r, 340),
    capPassing: 300, // oversample, then keep the first 300 that pass the gate
    licence: { spdx: "MIT", evidence: "https://github.com/uiverse-io/galaxy/blob/main/LICENSE" },
    tailwind: null, // every chosen item carries its own CSS
    bg: ["#e8e8e8", "#212121"], // the neutral greys uiverse.io shows its elements on
    install: () => "Copy the HTML and CSS (no package)",
  },
  hyperui: {
    repo: "hyperui",
    extract: (r) => sources.hyperui(r, 80),
    licence: { spdx: "MIT", evidence: "https://github.com/markmead/hyperui/blob/main/LICENSE" },
    tailwind: `@import "tailwindcss";\n@custom-variant dark (&:where(.dark, .dark *));`,
    bg: ["#ffffff", "#111827"],
    install: () => "Copy the HTML (Tailwind CSS v4)",
  },
  daisyui: {
    repo: "daisyui",
    extract: (r) => sources.daisyui(r, 80),
    licence: { spdx: "MIT", evidence: "https://github.com/saadeghi/daisyui/blob/master/LICENSE" },
    tailwind: `@import "tailwindcss";\n@plugin "daisyui" { themes: light --default, dark; }`,
    bg: ["var(--color-base-100)", "var(--color-base-100)"],
    // daisyUI themes switch on data-theme; mirror the shared ?mode=dark class onto it.
    headExtra: `<script>if(document.documentElement.classList.contains("dark"))document.documentElement.setAttribute("data-theme","dark")</script>`,
    install: (it) =>
      it.needsCally ? "npm i -D daisyui@latest && npm i cally" : "npm i -D daisyui@latest",
  },
  flowbite: {
    repo: "flowbite",
    extract: (r) => sources.flowbite(r, 80),
    licence: {
      spdx: "MIT",
      evidence: "https://github.com/themesberg/flowbite/blob/main/LICENSE.md",
    },
    tailwind: `@import "tailwindcss";\n@import "flowbite/src/themes/default";\n@plugin "flowbite/plugin";\n@source "../node_modules/flowbite";\n@custom-variant dark (&:where(.dark, .dark *));`,
    bg: ["var(--color-neutral-primary)", "var(--color-neutral-primary)"],
    vendorScript: path.join(TW, "node_modules/flowbite/dist/flowbite.min.js"),
    install: () => "npm i flowbite",
  },
};

const BASE_CSS = ([light, dark]) => `
:root{--cmp-bg:${light};color-scheme:light}
:root.dark{--cmp-bg:${dark};color-scheme:dark}
html,body{margin:0;min-height:100%;background:var(--cmp-bg)}
body{font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.cmp-stage{display:flex;justify-content:center;align-items:flex-start;padding:32px;box-sizing:border-box;width:100%}
.cmp-stage>.cmp-pattern{width:100%;height:320px;overflow:hidden;border-radius:12px}
`;

async function tailwind(slug, lib, items) {
  const content = path.join(WORK, "html", slug, "content");
  fs.rmSync(content, { recursive: true, force: true });
  fs.mkdirSync(content, { recursive: true });
  for (const it of items)
    fs.writeFileSync(
      path.join(content, `${safeName(it.name)}.html`),
      `<div class="${it.wrapClass ?? ""}">${it.html}</div>${it.darkHtml ?? ""}`,
    );
  const input = path.join(TW, `${slug}.css`); // inside the tool project so @import/@plugin resolve
  fs.writeFileSync(input, `${lib.tailwind}\n@source "${path.relative(TW, content)}";\n`);
  const out = path.join(WORK, "html", slug, "out.css");
  await exec(
    process.execPath,
    [
      path.join(TW, "node_modules/@tailwindcss/cli/dist/index.mjs"),
      "-i",
      input,
      "-o",
      out,
      "--minify",
    ],
    { cwd: TW, maxBuffer: 20e6 },
  );
  return fs.readFileSync(out, "utf8");
}

function page(slug, lib, it, { name }) {
  // Light/dark twins: both kept as templates, the matching one is written into the parser stream
  // (document.write) so the component's own inline scripts still run.
  const markup = it.darkHtml
    ? `<template id="cmp-light">${it.html}</template><template id="cmp-dark">${it.darkHtml}</template><script>document.write(document.getElementById(document.documentElement.classList.contains("dark") ? "cmp-dark" : "cmp-light").innerHTML)</script>`
    : it.html;
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex" />
    <title>${esc(name)}: ${esc(it.title)}</title>
${HEAD()}${lib.headExtra ? `    ${lib.headExtra}\n` : ""}    <link rel="stylesheet" href="../assets/${slug}.css" />
${it.css ? `    <style>\n${it.css}\n    </style>\n` : ""}  </head>
  <body>
    <div id="root"><main class="cmp-stage"><div id="cmp-item" class="${esc(it.wrapClass ?? "")}">${markup}</div></main></div>
${it.needsCally ? `    <script type="module" src="../assets/cally.js"></script>\n` : ""}${lib.vendorScript ? `    <script src="../assets/${slug}.js"></script>\n` : ""}    <script src="../assets/bridge.js"></script>
  </body>
</html>
`;
}

export async function buildHtmlLibrary(slug, gate) {
  const started = Date.now();
  const lib = LIBS[slug];
  const repo = path.join(REPOS, lib.repo);
  const libName = {
    uiverse: "Uiverse",
    hyperui: "HyperUI",
    daisyui: "daisyUI",
    flowbite: "Flowbite",
  }[slug];
  const items = lib.extract(repo);
  log(`▶ ${slug} [html] ${items.length} items`);
  const out = path.join(DIST, slug);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, "p"), { recursive: true });
  fs.mkdirSync(path.join(out, "assets"), { recursive: true });
  const css = (lib.tailwind ? await tailwind(slug, lib, items) : "") + BASE_CSS(lib.bg);
  fs.writeFileSync(path.join(out, "assets", `${slug}.css`), css);
  fs.writeFileSync(path.join(out, "assets", "bridge.js"), await bridgeScript());
  if (lib.vendorScript) fs.copyFileSync(lib.vendorScript, path.join(out, "assets", `${slug}.js`));
  if (items.some((it) => it.needsCally))
    fs.copyFileSync(
      path.join(TW, "node_modules/cally/dist/cally.js"),
      path.join(out, "assets", "cally.js"),
    );
  for (const it of items)
    fs.writeFileSync(
      path.join(out, "p", `${safeName(it.name)}.html`),
      page(slug, lib, it, { name: libName }),
    );

  const twVersion = JSON.parse(
    fs.readFileSync(path.join(TW, "node_modules/tailwindcss/package.json"), "utf8"),
  ).version;
  const pkgVersion = (p) =>
    JSON.parse(fs.readFileSync(path.join(TW, "node_modules", p, "package.json"), "utf8")).version;
  const packages = {
    uiverse: [],
    hyperui: ["tailwindcss"],
    daisyui: ["tailwindcss", "daisyui"],
    flowbite: ["tailwindcss", "flowbite"],
  }[slug];
  const ready = items.map((it) => {
    const pk = [...packages, ...(it.needsCally ? ["cally"] : [])];
    return {
      ...it,
      install: lib.install(it),
      facts: {
        primitives: [],
        engines:
          slug === "flowbite" && it.componentType === "date-picker"
            ? ["Flowbite Datepicker"]
            : it.needsCally
              ? ["Cally"]
              : [],
        packages: pk,
        versions: Object.fromEntries(
          pk.map((p) => [p, p === "tailwindcss" ? twVersion : pkgVersion(p)]),
        ),
        filesAdded: it.sources.length,
      },
    };
  });
  return gateAndRecord({
    gate,
    slug,
    adapter: "html",
    items: ready,
    licence: lib.licence.spdx,
    notes: { licenceEvidence: lib.licence.evidence, sourceCommit: await headCommit(repo) },
    concurrency: 4,
    started,
    capPassing: lib.capPassing,
  });
}

async function headCommit(repo) {
  try {
    return (await exec("git", ["-C", repo, "rev-parse", "HEAD"])).stdout.trim();
  } catch {
    return null;
  }
}
