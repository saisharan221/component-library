// 03.8 npm adapter: one Vite + React project per library (cloned from tools/previews/template, then
// `npm i` of the library's packages), one demo per compare type under adapters/npm/<slug>/, built
// as a multi-page app so every preview shares React and the library's chunks.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { cloneDir, ensureTemplateInstalled } from "../../pipeline/paths.mjs";
import {
  ADAPTERS,
  DIST,
  gateAndRecord,
  HEAD,
  log,
  PREVIEWS,
  RUNTIME,
  readJson,
  recordLibraryFailure,
  safeName,
  WORK,
} from "../common.mjs";

const exec = promisify(execFile);
const TEMPLATE = path.join(PREVIEWS, "template");
const BUDGET_MS = 25 * 60_000;

// packages: installed into the project; base: always part of the install command.
// primitives: the headless layer the library builds on (03.7 facts). Licences from libraries.json,
// checked against each repo's LICENSE (evidence URLs below).
export const LIBS = {
  mui: {
    packages: [
      "@mui/material",
      "@emotion/react",
      "@emotion/styled",
      "@mui/x-date-pickers",
      "@mui/x-charts",
      "dayjs",
      "lucide-react",
    ],
    base: ["@mui/material", "@emotion/react", "@emotion/styled"],
    primitives: [],
    licence: {
      spdx: "MIT",
      evidence:
        "https://github.com/mui/material-ui/blob/master/LICENSE (x-date-pickers, x-charts: https://github.com/mui/mui-x/blob/master/LICENSE)",
    },
  },
  mantine: {
    packages: [
      "@mantine/core",
      "@mantine/hooks",
      "@mantine/dates",
      "@mantine/spotlight",
      "@mantine/notifications",
      "@mantine/charts",
      "recharts",
      "dayjs",
      "lucide-react",
    ],
    base: ["@mantine/core", "@mantine/hooks"],
    primitives: [],
    licence: { spdx: "MIT", evidence: "https://github.com/mantinedev/mantine/blob/master/LICENSE" },
  },
  "chakra-ui": {
    packages: [
      "@chakra-ui/react",
      "@emotion/react",
      "@chakra-ui/charts",
      "recharts",
      "lucide-react",
    ],
    base: ["@chakra-ui/react", "@emotion/react"],
    primitives: ["Ark UI"],
    licence: { spdx: "MIT", evidence: "https://github.com/chakra-ui/chakra-ui/blob/main/LICENSE" },
  },
  "ant-design": {
    packages: ["antd", "@ant-design/plots", "lucide-react"],
    base: ["antd"],
    primitives: [],
    licence: {
      spdx: "MIT",
      evidence: "https://github.com/ant-design/ant-design/blob/master/LICENSE",
    },
  },
  heroui: {
    packages: ["@heroui/react", "@heroui/styles", "lucide-react"],
    base: ["@heroui/react", "@heroui/styles"],
    primitives: ["React Aria"],
    tailwind: true,
    licence: {
      spdx: "Apache-2.0",
      evidence: "https://github.com/heroui-inc/heroui/blob/main/LICENSE",
    },
  },
  "radix-themes": {
    packages: ["@radix-ui/themes", "lucide-react"],
    base: ["@radix-ui/themes"],
    primitives: ["Radix UI"],
    licence: { spdx: "MIT", evidence: "https://github.com/radix-ui/themes/blob/main/LICENSE" },
  },
  "react-aria-components": {
    packages: ["react-aria-components", "lucide-react"],
    base: ["react-aria-components"],
    primitives: ["React Aria"],
    tailwind: true,
    licence: {
      spdx: "Apache-2.0",
      evidence: "https://github.com/adobe/react-spectrum/blob/main/LICENSE",
    },
  },
  "headless-ui": {
    packages: ["@headlessui/react", "lucide-react"],
    base: ["@headlessui/react"],
    primitives: ["Headless UI"],
    tailwind: true,
    licence: {
      spdx: "MIT",
      evidence: "https://github.com/tailwindlabs/headlessui/blob/main/LICENSE",
    },
  },
};

const ENGINES = [
  ["dayjs", "dayjs"],
  ["@internationalized/date", "@internationalized/date"],
  ["date-fns", "date-fns"],
  ["@tanstack/react-table", "TanStack Table"],
];

/** Demo header: `// @type x`, `// @title …`, `// @description …`, `// @doc url`. */
function readDemo(file) {
  const code = fs.readFileSync(file, "utf8");
  const tag = (k) => code.match(new RegExp(`^// @${k} (.+)$`, "m"))?.[1].trim();
  const imports = [...code.matchAll(/from\s+["']([^."'][^"']*)["']/g)]
    .map((m) => m[1])
    .map((s) => (s.startsWith("@") ? s.split("/").slice(0, 2).join("/") : s.split("/")[0]));
  return {
    code,
    extra: (tag("packages") ?? "").split(/\s+/).filter(Boolean),
    type: tag("type"),
    title: tag("title"),
    description: tag("description"),
    doc: tag("doc"),
    imports: [...new Set(imports)].filter((p) => p !== "react" && p !== "react-dom"),
  };
}

export async function buildNpmLibrary(slug, gate) {
  const started = Date.now();
  const cfg = LIBS[slug];
  const demoDir = path.join(ADAPTERS, "npm", slug);
  const dir = path.join(WORK, "npm", slug);
  const demos = fs
    .readdirSync(demoDir)
    .filter((f) => /^[a-z].*\.tsx$/.test(f))
    .sort()
    .map((f) => ({ name: f.replace(/\.tsx$/, ""), ...readDemo(path.join(demoDir, f)) }));
  log(`▶ ${slug} [npm] ${demos.length} demos`);

  // Project: template clone + the library's packages (kept between runs; a package added to
  // LIBS since the last run triggers a fresh install).
  if (cfg.packages.some((p) => !fs.existsSync(path.join(dir, "node_modules", p, "package.json")))) {
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    if (!fs.existsSync(dir)) {
      ensureTemplateInstalled();
      cloneDir(TEMPLATE, dir);
    }
    try {
      await exec("npm", ["i", "--no-audit", "--no-fund", "--loglevel=error", ...cfg.packages], {
        cwd: dir,
        timeout: 10 * 60_000,
        maxBuffer: 50e6,
      });
    } catch (error) {
      return recordLibraryFailure(
        slug,
        "npm",
        `install: ${String(error.stderr ?? error.message)
          .trim()
          .split("\n")
          .at(-1)
          .slice(0, 160)}`,
        cfg.licence.spdx,
      );
    }
  }

  // Sources: demos + the library setup (_provider.tsx, _setup.css) into src/demos.
  const src = path.join(dir, "src");
  fs.rmSync(path.join(src, "demos"), { recursive: true, force: true });
  fs.cpSync(demoDir, path.join(src, "demos"), { recursive: true });
  fs.copyFileSync(path.join(RUNTIME, "bridge.ts"), path.join(src, "bridge.ts"));
  writeEntries(dir, slug, demos);

  // Build all; if the whole build fails, build one at a time to find the broken demos.
  const broken = new Map();
  let res = await vite(dir);
  if (!res.ok) {
    for (const d of demos) {
      if (Date.now() - started > BUDGET_MS) {
        broken.set(d.name, "library time budget used");
        continue;
      }
      const one = await vite(dir, d.name);
      if (!one.ok) broken.set(d.name, `build: ${firstError(one.out)}`);
    }
    const good = demos.filter((d) => !broken.has(d.name));
    if (!good.length)
      return recordLibraryFailure(slug, "npm", `build: ${firstError(res.out)}`, cfg.licence.spdx);
    writeEntries(dir, slug, good);
    res = await vite(dir);
    if (!res.ok)
      return recordLibraryFailure(slug, "npm", `build: ${firstError(res.out)}`, cfg.licence.spdx);
  }
  const target = path.join(DIST, slug);
  fs.rmSync(target, { recursive: true, force: true });
  fs.cpSync(path.join(dir, "out"), target, { recursive: true });

  const version = (p) => {
    const f = path.join(dir, "node_modules", p, "package.json");
    return fs.existsSync(f) ? readJson(f).version : null;
  };
  const provider = fs.existsSync(path.join(demoDir, "_provider.tsx"))
    ? fs.readFileSync(path.join(demoDir, "_provider.tsx"), "utf8")
    : null;
  const setupCss = fs.existsSync(path.join(demoDir, "_setup.css"))
    ? fs.readFileSync(path.join(demoDir, "_setup.css"), "utf8")
    : null;
  const items = demos.map((d) => {
    const packages = [
      ...new Set([...cfg.base, ...d.imports.filter((p) => version(p)), ...d.extra]),
    ];
    return {
      name: d.name,
      componentType: d.type,
      title: d.title,
      description: `${d.description ?? d.title}${d.doc ? ` Based on ${d.doc}` : ""}`,
      failed: broken.get(d.name),
      install: `npm i ${packages.join(" ")}`,
      facts: {
        primitives: cfg.primitives,
        engines: ENGINES.filter(
          ([p]) =>
            d.imports.includes(p) ||
            d.extra.includes(p) ||
            (p === "dayjs" &&
              slug === "ant-design" &&
              (d.type === "date-picker" || d.type === "date-range-picker")),
        ).map(([, l]) => l),
        packages,
        versions: Object.fromEntries(packages.map((p) => [p, version(p)])),
        filesAdded: 1,
      },
      sources: [
        { path: `src/${d.name}.tsx`, content: d.code },
        ...(provider ? [{ path: "src/provider.tsx", content: provider }] : []),
        ...(setupCss ? [{ path: "src/setup.css", content: setupCss }] : []),
      ],
    };
  });
  return gateAndRecord({
    gate,
    slug,
    adapter: "npm",
    items,
    licence: cfg.licence.spdx,
    notes: { licenceEvidence: cfg.licence.evidence },
    concurrency: 3,
    started,
  });
}

function writeEntries(dir, slug, demos) {
  const head = HEAD();
  const name = {
    mui: "MUI",
    mantine: "Mantine",
    "chakra-ui": "Chakra UI",
    "ant-design": "Ant Design",
    heroui: "HeroUI",
    "radix-themes": "Radix Themes",
    "react-aria-components": "React Aria Components",
    "headless-ui": "Headless UI",
  }[slug];
  for (const sub of ["p", "src/entries"]) {
    fs.rmSync(path.join(dir, sub), { recursive: true, force: true });
    fs.mkdirSync(path.join(dir, sub), { recursive: true });
  }
  for (const d of demos) {
    const file = safeName(d.name);
    fs.writeFileSync(
      path.join(dir, "src/entries", `${file}.tsx`),
      `import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../demos/_setup.css";
import { startBridge } from "../bridge";
import Provider from "../demos/_provider";
import Demo from "../demos/${d.name}";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Provider>
      <main className="cmp-stage">
        <Demo />
      </main>
    </Provider>
  </StrictMode>,
);
startBridge();
`,
    );
    fs.writeFileSync(
      path.join(dir, "p", `${file}.html`),
      `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex" />
    <title>${name}: ${d.title}</title>
${head}  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/entries/${file}.tsx"></script>
  </body>
</html>
`,
    );
  }
  fs.writeFileSync(
    path.join(dir, "vite.config.ts"),
    `import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const only = process.env.PREVIEW_ONLY_ENTRY;
const pages = fs.readdirSync(path.resolve(__dirname, "p")).filter((f) => f.endsWith(".html") && (!only || f === only + ".html"));

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  logLevel: "warn",
  build: {
    outDir: process.env.OUT_DIR ?? "out",
    emptyOutDir: true,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 5000,
    reportCompressedSize: false,
    rollupOptions: {
      input: Object.fromEntries(pages.map((f) => [f.replace(/\\.html$/, ""), path.resolve(__dirname, "p", f)])),
      output: {
        manualChunks(id) {
          if (/node_modules\\/(react|react-dom|scheduler)\\//.test(id)) return "vendor";
        },
      },
    },
  },
});
`,
  );
}

async function vite(dir, only) {
  const out = only ? path.join(dir, "out-single") : path.join(dir, "out");
  try {
    const { stdout, stderr } = await exec(path.join(dir, "node_modules/.bin/vite"), ["build"], {
      cwd: dir,
      timeout: 6 * 60_000,
      maxBuffer: 50e6,
      env: { ...process.env, OUT_DIR: out, PREVIEW_ONLY_ENTRY: only ?? "" },
    });
    return { ok: true, out: stdout + stderr };
  } catch (error) {
    return { ok: false, out: String(error.stdout ?? "") + String(error.stderr ?? error.message) };
  } finally {
    if (only) fs.rmSync(out, { recursive: true, force: true });
  }
}

function firstError(out) {
  const lines = String(out)
    // biome-ignore lint/suspicious/noControlCharactersInRegex: strips ANSI colour codes from tool output
    .replace(/\x1b\[[0-9;]*m/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const after = lines.findIndex((l) => /^error during build:/.test(l));
  if (after >= 0)
    return lines
      .slice(after + 1, after + 3)
      .join(" ")
      .replace(/\/Users\/[^ ]*\.work-adapters\/npm\/[^/]+\//g, "")
      .slice(0, 300);
  return (
    lines.find((l) => /error|failed|could not|cannot|not exported|unexpected/i.test(l)) ??
    lines.at(-1) ??
    "build failed"
  ).slice(0, 300);
}
