// 03.1/03.4/03.7: install once, build many. One Vite project per library; every chosen item is
// added with the shadcn CLI into that project, then all previews build together as a multi-page
// app sharing hashed vendor JS and CSS.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { cloneDir, DIST, ensureTemplateInstalled, PREVIEWS, RUNTIME, TEMPLATE } from "./paths.mjs";

export { DIST };

const exec = promisify(execFile);
export const WORK = path.join(PREVIEWS, ".work");

const PRIMITIVES = [
  ["@radix-ui", "Radix UI"],
  ["radix-ui", "Radix UI"],
  ["@base-ui", "Base UI"],
  ["react-aria", "React Aria"],
  ["@ark-ui", "Ark UI"],
  ["@headlessui", "Headless UI"],
  ["vaul", "Vaul"],
  ["cmdk", "cmdk"],
];
const ENGINES = [
  ["react-day-picker", "react-day-picker"],
  ["@internationalized/date", "@internationalized/date"],
  ["date-fns", "date-fns"],
  ["dayjs", "dayjs"],
  ["@tanstack/react-table", "TanStack Table"],
  ["recharts", "Recharts"],
  ["motion", "Motion"],
  ["framer-motion", "Motion"],
  ["gsap", "GSAP"],
  ["three", "three.js"],
  ["@react-three/fiber", "React Three Fiber"],
  ["embla-carousel", "Embla"],
  ["sonner", "Sonner"],
  ["ogl", "OGL"],
];

export const safeName = (s) => s.replace(/[^a-zA-Z0-9_-]+/g, "-");
const pascal = (s) =>
  s.replace(/(^|[-_\s/]+)(\w)/g, (_, __, c) => c.toUpperCase()).replace(/[^A-Za-z0-9]/g, "");

function snapshot(dir) {
  const out = new Map();
  if (!fs.existsSync(dir)) return out;
  for (const rel of fs.readdirSync(dir, { recursive: true }).map(String)) {
    if (rel.includes("node_modules")) continue;
    const full = path.join(dir, rel);
    const st = fs.statSync(full);
    if (st.isFile()) out.set(rel, st.mtimeMs);
  }
  return out;
}
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));

/** Pick the component to render from a source file. */
export function pickExport(source, itemName) {
  const names = [
    ...source.matchAll(
      /export\s+(?:default\s+)?(?:async\s+)?(?:function|const|class)\s+([A-Z]\w*)/g,
    ),
  ].map((m) => m[1]);
  const named = [...source.matchAll(/export\s*\{([^}]+)\}/g)].flatMap((m) =>
    m[1]
      .split(",")
      .map((s) =>
        s
          .trim()
          .split(/\s+as\s+/)
          .pop(),
      )
      .filter((n) => /^[A-Z]/.test(n ?? "")),
  );
  const hasDefault = /export\s+default\s+/.test(source);
  if (hasDefault) return { name: "Preview", isDefault: true };
  const all = [...new Set([...names, ...named])];
  const want = pascal(itemName);
  const exact =
    all.find((n) => n === want) ??
    all.find((n) => n.toLowerCase().includes(want.toLowerCase().replace(/demo$/, ""))) ??
    all.find((n) => /demo|example/i.test(n)) ??
    all[0];
  if (!exact) return undefined;
  return { name: exact, isDefault: false };
}

const SECRET_ENV_PATTERN =
  /^(DATABASE_URL|DIRECT_DATABASE_URL|R2_|CLERK_|VITE_CLERK_|GITHUB_TOKEN|GH_TOKEN|CLOUDFLARE_|AWS_)/i;

function sanitizedEnv(extra) {
  const clean = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (!SECRET_ENV_PATTERN.test(key)) clean[key] = value;
  }
  return { ...clean, CI: "1", npm_config_yes: "true", ...extra };
}

export class LibraryProject {
  constructor(lib, override) {
    this.lib = lib;
    this.override = override ?? {};
    this.dir = path.join(WORK, lib.slug);
    this.log = [];
  }

  async run(cmd, args, opts = {}) {
    const started = Date.now();
    try {
      const { stdout, stderr } = await exec(cmd, args, {
        cwd: this.dir,
        maxBuffer: 50_000_000,
        timeout: opts.timeout ?? 180_000,
        env: sanitizedEnv(opts.env),
      });
      return { ok: true, out: stdout + stderr, ms: Date.now() - started };
    } catch (error) {
      return {
        ok: false,
        out: String(error.stdout ?? "") + String(error.stderr ?? error.message),
        ms: Date.now() - started,
        timedOut: error.killed,
      };
    }
  }

  /** Clone the template (copy-on-write where possible) unless the project already exists. */
  prepare() {
    const fresh = !fs.existsSync(path.join(this.dir, "package.json"));
    if (fresh) {
      fs.mkdirSync(WORK, { recursive: true });
      fs.rmSync(this.dir, { recursive: true, force: true });
      // Copy-on-write clone: node_modules costs almost no disk until a library changes it.
      ensureTemplateInstalled();
      cloneDir(TEMPLATE, this.dir);
      const config = readJson(path.join(this.dir, "components.json"));
      const urlTemplate = this.override.urlTemplate ?? this.lib.urlTemplate;
      if (this.lib.namespace && this.lib.namespace !== "@shadcn" && urlTemplate) {
        // proxyOrigin is set for libraries whose items use bare self-references (registry-proxy.mjs).
        const url = this.override.proxyOrigin
          ? `${this.override.proxyOrigin}/r/${this.lib.slug}/{name}.json`
          : urlTemplate.replace("{style}", this.lib.style ?? "new-york-v4");
        config.registries = { [this.lib.namespace]: url };
      }
      fs.writeFileSync(path.join(this.dir, "components.json"), JSON.stringify(config, null, 2));
      fs.copyFileSync(path.join(RUNTIME, "bridge.ts"), path.join(this.dir, "src/bridge.ts"));
      this.basePkg = readJson(path.join(this.dir, "package.json"));
      fs.writeFileSync(path.join(this.dir, ".base-package.json"), JSON.stringify(this.basePkg));
    } else {
      this.basePkg = readJson(path.join(this.dir, ".base-package.json"));
    }
    return fresh;
  }

  itemRef(name) {
    return this.lib.namespace && this.lib.namespace !== "@shadcn"
      ? `${this.lib.namespace}/${name}`
      : name;
  }

  /** `npx shadcn@latest add <ref…>` for one item name or several (a composed demo). */
  installCommand(names) {
    const refs = (Array.isArray(names) ? names : [names]).map((n) => this.itemRef(n));
    return `npx shadcn@latest add ${refs.join(" ")}`;
  }

  /** Add several items in turn (a composed demo); merged like one add, ok only if all were. */
  async addAll(names) {
    const merged = { ok: true, out: "", changed: [], created: [], deps: [], ms: 0 };
    for (const name of names) {
      const res = await this.add(name);
      merged.ms += res.ms ?? 0;
      merged.changed.push(...res.changed.filter((f) => !merged.changed.includes(f)));
      merged.created.push(...res.created.filter((f) => !merged.created.includes(f)));
      merged.deps.push(...res.deps.filter((d) => !merged.deps.includes(d)));
      if (!res.ok) return { ...merged, ok: false, out: `${name}: ${res.out}` };
    }
    return merged;
  }

  /** shadcn add one item; returns the files it created or changed and the deps it added. */
  async add(name, { timeout = 150_000 } = {}) {
    const src = path.join(this.dir, "src");
    const before = snapshot(src);
    const pkgBefore = readJson(path.join(this.dir, "package.json"));
    const res = await this.run(
      path.join(this.dir, "node_modules/.bin/shadcn"),
      ["add", this.itemRef(name), "--yes", "--overwrite", "--silent"],
      { timeout },
    );
    const after = snapshot(src);
    const changed = [...after.keys()].filter(
      (f) => !before.has(f) || before.get(f) !== after.get(f),
    );
    const created = changed.filter((f) => !before.has(f));
    const pkgAfter = readJson(path.join(this.dir, "package.json"));
    const deps = Object.keys(pkgAfter.dependencies ?? {}).filter(
      (d) => !(d in (pkgBefore.dependencies ?? {})),
    );
    const failed =
      !res.ok ||
      /Something went wrong|was not found|not found in registry|Unauthorized|403|401/i.test(
        res.out,
      );
    const message = res.out.match(/Message:\s*\n?\s*([^\n]+)/)?.[1];
    return {
      ok: !failed || created.length > 0,
      out: message ?? res.out.slice(-1500),
      changed,
      created,
      deps,
      ms: res.ms,
      timedOut: res.timedOut,
    };
  }

  /** Decide which installed file is the item's own component. */
  mainFile(name, created, changed) {
    const tsx = (list) => list.filter((f) => /\.(t|j)sx$/.test(f) && !f.startsWith("entries/"));
    let pool = [...new Set([...tsx(created), ...tsx(changed)])];
    // Re-adding an unchanged item touches nothing; fall back to files named after the item.
    if (!pool.length) {
      const all = [...snapshot(path.join(this.dir, "src")).keys()];
      const norm = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
      pool = tsx(all).filter(
        (f) => norm(path.basename(f).replace(/\.(t|j)sx$/, "")) === norm(name),
      );
    }
    const base = (f) =>
      path
        .basename(f)
        .replace(/\.(t|j)sx$/, "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
    name = name.toLowerCase().replace(/[^a-z0-9-]/g, "");
    const flat = name.replace(/-/g, "");
    return (
      pool.find((f) => base(f) === flat) ??
      pool.find((f) => base(f) === "index" && f.toLowerCase().includes(name.toLowerCase())) ??
      pool.find(
        (f) =>
          /demo|example/i.test(base(f)) &&
          f.toLowerCase().includes(name.toLowerCase().split("-")[0]),
      ) ??
      pool.find((f) => /demo|example/i.test(base(f))) ??
      pool.find((f) => !f.includes("/ui/")) ??
      pool[0]
    );
  }

  /** Write one HTML page + entry module per item. */
  writeEntries(entries) {
    fs.rmSync(path.join(this.dir, "p"), { recursive: true, force: true });
    fs.rmSync(path.join(this.dir, "src/entries"), { recursive: true, force: true });
    fs.mkdirSync(path.join(this.dir, "p"), { recursive: true });
    fs.mkdirSync(path.join(this.dir, "src/entries"), { recursive: true });
    if (this.override.indexCss)
      fs.writeFileSync(path.join(this.dir, "src/index.css"), this.override.indexCss);
    // Small, documented fixes to a library's installed files (overrides/<lib>.json → patches).
    // Idempotent: a patch applies only while its `find` text is still present.
    for (const patch of this.override.patches ?? []) {
      const file = path.join(this.dir, patch.file);
      if (!fs.existsSync(file)) continue;
      const text = fs.readFileSync(file, "utf8");
      if (text.includes(patch.find))
        fs.writeFileSync(file, text.replace(patch.find, patch.replace));
    }
    const head = fs.readFileSync(path.join(RUNTIME, "head.html"), "utf8");
    const provider = this.override.provider; // { import: "import { X } from '...'", wrapper: "X" }
    for (const e of entries) {
      const file = safeName(e.name);
      const importPath = `../${e.mainFile.replace(/\.(t|j)sx$/, "")}`;
      const layout =
        e.role === "block"
          ? "min-h-0 w-full"
          : "flex min-h-0 w-full items-start justify-center p-8";
      let body = `<${e.exportName.name} />`;
      if (provider) body = `<${provider.wrapper}>${body}</${provider.wrapper}>`;
      fs.writeFileSync(
        path.join(this.dir, "src/entries", `${file}.tsx`),
        `import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import { startBridge } from "../bridge";
${provider?.import ?? ""}
import ${e.exportName.isDefault ? e.exportName.name : `{ ${e.exportName.name} }`} from "${importPath}";
${this.override.triggerSelector ? `window.__CMP_TRIGGER__ = ${JSON.stringify(this.override.triggerSelector)};` : ""}
// The frame is taller than the content: paint the whole document in the library's background.
document.documentElement.classList.add("bg-background");
document.body.classList.add("bg-background", "text-foreground", "antialiased");
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <main className="${layout}">${body}</main>
  </StrictMode>,
);
startBridge();
`,
      );
      fs.writeFileSync(
        path.join(this.dir, "p", `${file}.html`),
        `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex" />
    <title>${this.lib.name}: ${e.name}</title>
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
      path.join(this.dir, "vite.config.ts"),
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
        // React and friends in one long-cached vendor chunk shared by every preview of this library.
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

  /** Build all entries; if the whole build fails, find the entries that break it and drop them. */
  async build(entries) {
    this.writeEntries(entries);
    const out = path.join(this.dir, "out");
    let res = await this.run(path.join(this.dir, "node_modules/.bin/vite"), ["build"], {
      env: { OUT_DIR: out, PREVIEW_ONLY_ENTRY: "" },
      timeout: 300_000,
    });
    const broken = new Map();
    if (!res.ok) {
      for (const e of entries) {
        const single = await this.run(path.join(this.dir, "node_modules/.bin/vite"), ["build"], {
          env: { OUT_DIR: path.join(this.dir, "out-single"), PREVIEW_ONLY_ENTRY: safeName(e.name) },
          timeout: 120_000,
        });
        if (!single.ok) broken.set(e.name, firstError(single.out));
      }
      fs.rmSync(path.join(this.dir, "out-single"), { recursive: true, force: true });
      const good = entries.filter((e) => !broken.has(e.name));
      if (!good.length) return { ok: false, broken, error: firstError(res.out) };
      this.writeEntries(good);
      res = await this.run(path.join(this.dir, "node_modules/.bin/vite"), ["build"], {
        env: { OUT_DIR: out, PREVIEW_ONLY_ENTRY: "" },
        timeout: 300_000,
      });
      if (!res.ok) return { ok: false, broken, error: firstError(res.out) };
    }
    // Publish: dist/<lib>/ gets p/*.html + assets/*.
    const target = path.join(DIST, this.lib.slug);
    fs.rmSync(path.join(target, "p"), { recursive: true, force: true });
    fs.rmSync(path.join(target, "assets"), { recursive: true, force: true });
    fs.mkdirSync(target, { recursive: true });
    fs.cpSync(out, target, { recursive: true });
    return { ok: true, broken };
  }

  /** 03.7 measured facts for one item. */
  facts(entry) {
    const src = path.join(this.dir, "src");
    const files = entry.files.filter((f) => fs.existsSync(path.join(src, f)));
    const sources = files
      .filter((f) => /\.(t|j)sx?$/.test(f))
      .map((f) => fs.readFileSync(path.join(src, f), "utf8"))
      .join("\n");
    const hits = (table) => [
      ...new Set(
        table
          .filter(([needle]) => sources.includes(`"${needle}`) || sources.includes(`'${needle}`))
          .map(([, label]) => label),
      ),
    ];
    const pkg = readJson(path.join(this.dir, "package.json"));
    const added = Object.keys(pkg.dependencies ?? {}).filter(
      (d) => !(d in (this.basePkg.dependencies ?? {})),
    );
    const used = added.filter((d) => sources.includes(`"${d}`) || sources.includes(`'${d}`));
    const versions = Object.fromEntries(
      used.map((d) => {
        const p = path.join(this.dir, "node_modules", d, "package.json");
        return [d, fs.existsSync(p) ? readJson(p).version : pkg.dependencies[d]];
      }),
    );
    return {
      primitives: hits(PRIMITIVES).filter((p) => !["Vaul", "cmdk"].includes(p)),
      engines: hits(ENGINES),
      packages: used,
      versions,
      filesAdded: files.length,
    };
  }

  /** Source files for "copy code" (the item's own files, not shared setup). */
  sources(entry) {
    const src = path.join(this.dir, "src");
    return entry.files
      .filter((f) => /\.(t|j)sx?$|\.css$/.test(f) && fs.existsSync(path.join(src, f)))
      .slice(0, 30)
      .map((f) => ({
        path: `src/${f}`,
        content: fs.readFileSync(path.join(src, f), "utf8").slice(0, 200_000),
      }));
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
      .replace(/\/[^ ]*\/\.work\/[^/]+\//g, "")
      .slice(0, 300);
  const hit =
    lines.find((l) => /error|failed|could not|cannot|not exported|unexpected/i.test(l)) ??
    lines.at(-1) ??
    "build failed";
  // biome-ignore lint/suspicious/noControlCharactersInRegex: strips ANSI colour codes from tool output
  return hit.replace(/\x1b\[[0-9;]*m/g, "").slice(0, 300);
}
