// Preview pipeline (Part 03). Resumable: per-library status lives in .work/_status/<lib>.json.
// Normally started through `bun run build-previews` (src/build.ts), which resolves REGISTRY_DATA_DIR.
//   node build.mjs                 hero phase (date picker + one visual type) for every library, then full phase
//   node build.mjs --phase hero    only the hero phase
//   node build.mjs --only a,b      only these library slugs
//   node build.mjs --manifest      only rewrite dist/manifest.json from status files
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { Gate } from "./pipeline/gate.mjs";
import { DIST, LibraryProject, pickExport, safeName } from "./pipeline/library.mjs";
import { OVERRIDES, STATUS_DIR } from "./pipeline/paths.mjs";
import { startRegistryProxy } from "./pipeline/registry-proxy.mjs";
import {
  loadItems,
  loadLibraries,
  selectItems,
  selectLibraries,
  withComposedItems,
} from "./pipeline/select.mjs";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? true) : undefined;
};
const WORKERS = Number(flag("workers") ?? 4);
const LIB_BUDGET_MS = 10 * 60_000; // ground rule 3: 10 minutes per registry library and phase
const started = Date.now();
const stamp = () => new Date().toTimeString().slice(0, 8);
const log = (...a) => console.log(stamp(), ...a);

fs.mkdirSync(STATUS_DIR, { recursive: true });
fs.mkdirSync(DIST, { recursive: true });

let proxy = null;
const statusFile = (slug) => path.join(STATUS_DIR, `${slug}.json`);
const readStatus = (slug) =>
  fs.existsSync(statusFile(slug))
    ? JSON.parse(fs.readFileSync(statusFile(slug), "utf8"))
    : { lib: slug, phases: {}, items: {} };
const writeStatus = (s) => fs.writeFileSync(statusFile(s.lib), JSON.stringify(s, null, 1));
const readOverride = (slug) =>
  fs.existsSync(path.join(OVERRIDES, `${slug}.json`))
    ? JSON.parse(fs.readFileSync(path.join(OVERRIDES, `${slug}.json`), "utf8"))
    : {};

// ---------------------------------------------------------------------------------------------
async function processLibrary(lib, phase, gate) {
  const status = readStatus(lib.slug);
  if (status.phases[phase]?.done && !flag("force")) return status;
  const override = readOverride(lib.slug);
  if (override.proxyBareDeps && proxy) override.proxyOrigin = proxy.origin;
  const deadline = Date.now() + LIB_BUDGET_MS;
  const items = withComposedItems(loadItems(lib.slug), override.composed);
  const wanted = selectItems(lib, items, {
    phase,
    skip: override.skip ?? [],
    prefer: Object.keys(override.demos ?? {}),
  });
  const todo = wanted.filter((it) => !status.items[it.name]);
  status.name = lib.name;
  const interrupted = Object.values(status.items).some((s) => s.status === "installed");
  if (!todo.length && !interrupted) {
    status.phases[phase] = {
      done: true,
      at: new Date().toISOString(),
      note: wanted.length ? "nothing new" : "no eligible items",
    };
    writeStatus(status);
    return status;
  }
  log(`▶ ${lib.slug} [${phase}] ${todo.length} items`);
  const project = new LibraryProject(lib, override);
  // A project folder without recorded items is left over from an older run: start clean.
  if (!Object.keys(status.items).length) fs.rmSync(project.dir, { recursive: true, force: true });
  const fresh = project.prepare();

  // Setup items (a library's base styles) go in before any component.
  if (fresh && override.extraDeps?.length) {
    const res = await project.run("npm", ["i", "--no-audit", "--no-fund", ...override.extraDeps], {
      timeout: 240_000,
    });
    status.extraDeps = res.ok ? override.extraDeps : `failed: ${tail(res.out)}`;
  }
  if (fresh) {
    const setup = [
      ...new Set([
        ...(override.setupItems ?? []),
        ...items
          .filter((it) => it.role === "style" && /^(base|foundation|setup)$/.test(it.name))
          .map((it) => it.name),
      ]),
    ];
    for (const name of setup) {
      const res = await project.add(name);
      status.setup = {
        ...(status.setup ?? {}),
        [name]: res.ok ? "installed" : `failed: ${tail(res.out)}`,
      };
    }
  }

  // Install once, build many: add every item into the one project.
  for (const it of todo) {
    if (Date.now() > deadline - 2 * 60_000) {
      status.items[it.name] = {
        status: "skipped",
        reason: "library time budget used",
        componentType: it.componentType,
        role: it.role,
      };
      continue;
    }
    const res = it.composedOf ? await project.addAll(it.composedOf) : await project.add(it.name);
    const base = {
      componentType: it.componentType,
      role: it.role,
      title: it.title,
      description: it.description,
      phase,
      ...(it.composedOf ? { composedOf: it.composedOf } : {}),
    };
    if (!res.ok) {
      status.items[it.name] = { ...base, status: "failed", reason: `install: ${tail(res.out)}` };
      continue;
    }
    // An override can supply a tiny demo for components that need props or children to render.
    const demo = override.demos?.[it.name];
    if (demo) {
      const rel = `demos/${safeName(it.name)}.tsx`;
      fs.mkdirSync(path.join(project.dir, "src/demos"), { recursive: true });
      fs.writeFileSync(path.join(project.dir, "src", rel), demo);
      res.changed.unshift(rel);
    }
    const mainFile = demo
      ? `demos/${safeName(it.name)}.tsx`
      : project.mainFile(it.name, res.created, res.changed);
    if (!mainFile) {
      status.items[it.name] = { ...base, status: "failed", reason: "install: no component file" };
      continue;
    }
    const exportName = pickExport(
      fs.readFileSync(path.join(project.dir, "src", mainFile), "utf8"),
      it.name,
    );
    if (!exportName) {
      status.items[it.name] = {
        ...base,
        status: "failed",
        reason: `no component export in ${mainFile}`,
      };
      continue;
    }
    status.items[it.name] = {
      ...base,
      status: "installed",
      mainFile,
      exportName,
      files: [...new Set([mainFile, ...res.changed.filter((f) => /\.(t|j)sx?$|\.css$/.test(f))])],
      deps: res.deps,
    };
  }
  writeStatus(status);

  // Build every installed or previously passing item (the dist folder is replaced as a whole).
  const buildable = () =>
    Object.entries(status.items)
      .filter(([, s]) => ["installed", "passed", "built"].includes(s.status))
      .map(([name, s]) => ({ name, ...s }));
  let result = await buildAndGate(project, status, buildable(), gate);

  // 03.2: nothing passes → try once to infer setup (import CSS files the library installed), then give up.
  const passing = () => Object.values(status.items).filter((s) => s.status === "passed").length;
  if (
    !passing() &&
    Object.values(status.items).some(
      (s) => s.status === "failed" && /gate|blank|CSS|fonts/i.test(s.reason ?? ""),
    ) &&
    !status.inferred
  ) {
    status.inferred = inferSetup(project);
    if (status.inferred) {
      for (const s of Object.values(status.items))
        if (s.status === "failed" && /^gate/.test(s.reason ?? "")) s.status = "installed";
      result = await buildAndGate(project, status, buildable(), gate);
    }
  }
  if (!result.ok && !passing()) status.libraryStatus = "failed";
  else status.libraryStatus = passing() ? "ok" : "needs-override";
  if (status.libraryStatus !== "ok") status.symptom = summariseFailures(status);
  status.phases[phase] = {
    done: true,
    at: new Date().toISOString(),
    ms: Date.now() - (deadline - LIB_BUDGET_MS),
  };
  writeStatus(status);
  log(
    `■ ${lib.slug} [${phase}] ${passing()} passing · ${status.libraryStatus}${status.symptom ? ` (${status.symptom})` : ""}`,
  );
  return status;
}

async function buildAndGate(project, status, entries, gate) {
  if (!entries.length) return { ok: false };
  const built = await project.build(entries);
  for (const [name, error] of built.broken ?? [])
    status.items[name] = { ...status.items[name], status: "failed", reason: `build: ${error}` };
  if (!built.ok) {
    for (const e of entries)
      if (!built.broken?.has(e.name))
        status.items[e.name] = {
          ...status.items[e.name],
          status: "failed",
          reason: `build: ${built.error}`,
        };
    writeStatus(status);
    return { ok: false };
  }
  const libDir = path.join(DIST, project.lib.slug);
  fs.mkdirSync(path.join(libDir, "thumbs"), { recursive: true });
  fs.mkdirSync(path.join(libDir, "src"), { recursive: true });
  const sizes = measureSizes(libDir);
  for (const e of entries) {
    if (built.broken?.has(e.name)) continue;
    const s = status.items[e.name];
    const file = safeName(e.name);
    s.path = `${project.lib.slug}/p/${file}.html`;
    s.size = sizes[file];
    if (s.status === "passed") continue; // already gated in an earlier phase; the code is unchanged
    const verdict = await gate.check(s.path, path.join(libDir, "thumbs", file));
    if (verdict.status !== "passed") {
      Object.assign(s, { status: "failed", reason: `gate: ${verdict.reason}` });
      continue;
    }
    Object.assign(s, {
      status: "passed",
      height: verdict.height,
      ink: verdict.ink,
      thumbs: {
        light: `${project.lib.slug}/thumbs/${file}-light.webp`,
        dark: `${project.lib.slug}/thumbs/${file}-dark.webp`,
        phone: `${project.lib.slug}/thumbs/${file}-phone.webp`,
      },
      facts: project.facts(s),
      install: project.installCommand(s.composedOf ?? [e.name]),
      sourceFile: `${project.lib.slug}/src/${file}.json`,
      gatedAt: new Date().toISOString(),
    });
    fs.writeFileSync(
      path.join(libDir, "src", `${file}.json`),
      JSON.stringify({ item: e.name, files: project.sources(s) }),
    );
    writeStatus(status);
  }
  writeStatus(status);
  return { ok: true };
}

/** Gzipped size per page: total (cold) and incremental (beyond assets shared with other pages). */
function measureSizes(libDir) {
  const pages = fs.existsSync(path.join(libDir, "p"))
    ? fs.readdirSync(path.join(libDir, "p")).filter((f) => f.endsWith(".html"))
    : [];
  const gz = new Map();
  const gzOf = (rel) => {
    if (!gz.has(rel)) {
      const f = path.join(libDir, rel);
      gz.set(rel, fs.existsSync(f) ? zlib.gzipSync(fs.readFileSync(f)).length : 0);
    }
    return gz.get(rel);
  };
  // Follow static imports so chunk graphs are counted, not just the entry script.
  const closure = (rel, seen = new Set()) => {
    if (seen.has(rel)) return seen;
    seen.add(rel);
    if (rel.endsWith(".js")) {
      const code = fs.readFileSync(path.join(libDir, rel), "utf8");
      for (const m of code.matchAll(/(?:from|import)\s*["']\.\/([^"']+\.(?:js|css))["']/g))
        closure(`assets/${m[1]}`, seen);
    }
    return seen;
  };
  const refs = {};
  for (const page of pages) {
    const html = fs.readFileSync(path.join(libDir, "p", page), "utf8");
    const assets = new Set();
    for (const m of html.matchAll(/(?:src|href)="\.\.\/(assets\/[^"]+)"/g)) closure(m[1], assets);
    refs[page.replace(/\.html$/, "")] = { html: `p/${page}`, assets };
  }
  const usage = new Map();
  for (const r of Object.values(refs))
    for (const a of r.assets) usage.set(a, (usage.get(a) ?? 0) + 1);
  const out = {};
  for (const [name, r] of Object.entries(refs)) {
    const total = gzOf(r.html) + [...r.assets].reduce((n, a) => n + gzOf(a), 0);
    const incremental =
      gzOf(r.html) +
      [...r.assets].filter((a) => usage.get(a) === 1).reduce((n, a) => n + gzOf(a), 0);
    out[name] = {
      totalGzipKB: Math.round(total / 1024),
      incrementalGzipKB: Math.round(incremental / 1024),
    };
  }
  return out;
}

/** 03.2 inference: import stylesheets the library installed but nothing imports. */
function inferSetup(project) {
  const src = path.join(project.dir, "src");
  const css = fs
    .readdirSync(src, { recursive: true })
    .map(String)
    .filter((f) => f.endsWith(".css") && f !== "index.css" && !f.includes("node_modules"));
  if (!css.length) return false;
  const index = path.join(src, "index.css");
  const current = fs.readFileSync(index, "utf8");
  const imports = css.filter((f) => !current.includes(f)).map((f) => `@import "./${f}";`);
  if (!imports.length) return false;
  // @import must come first; keep tailwind's import at the top.
  const [first, ...rest] = current.split("\n");
  fs.writeFileSync(index, [first, ...imports, ...rest].join("\n"));
  project.override.indexCss = undefined;
  return `imported ${imports.length} stylesheet(s): ${css.slice(0, 3).join(", ")}`;
}

function summariseFailures(status) {
  const reasons = Object.values(status.items)
    .filter((s) => s.status === "failed")
    .map(
      (s) =>
        s.reason.replace(/[:(].*$/, "").trim() +
        ": " +
        s.reason.split(":").slice(1).join(":").trim().slice(0, 60),
    );
  const counts = {};
  for (const r of reasons) counts[r] = (counts[r] ?? 0) + 1;
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([r, n]) => `${n}× ${r}`)
    .join("; ");
}
const tail = (out) =>
  String(out)
    // biome-ignore lint/suspicious/noControlCharactersInRegex: strips ANSI colour codes from tool output
    .replace(/\x1b\[[0-9;]*m/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(-2)
    .join(" ")
    .slice(0, 200);

// ---------------------------------------------------------------------------------------------
// 03.9 manifest: lib → items with paths, thumbnails, facts, status, adapter, install and credit.
export function writeManifest() {
  const libraries = Object.fromEntries(loadLibraries().map((l) => [l.slug, l]));
  const manifest = { generatedAt: new Date().toISOString(), libraries: {} };
  let passed = 0;
  let failed = 0;
  for (const f of fs
    .readdirSync(STATUS_DIR)
    .filter((f) => f.endsWith(".json") && !f.startsWith("_"))) {
    const s = JSON.parse(fs.readFileSync(path.join(STATUS_DIR, f), "utf8"));
    const lib = libraries[s.lib] ?? {};
    const items = {};
    for (const [name, it] of Object.entries(s.items)) {
      if (it.status === "passed") passed++;
      else if (it.status === "failed") failed++;
      if (it.status !== "passed") continue;
      items[name] = {
        title: it.title ?? null,
        description: it.description ?? null,
        componentType: it.componentType,
        role: it.role,
        path: it.path,
        thumbs: it.thumbs,
        height: it.height,
        facts: it.facts,
        size: it.size,
        install: it.install,
        sourceFile: it.sourceFile,
      };
    }
    manifest.libraries[s.lib] = {
      name: lib.name ?? s.name ?? s.lib,
      adapter: s.adapter ?? lib.adapter ?? "registry",
      status: s.libraryStatus ?? "pending",
      symptom: s.symptom,
      credit: {
        library: lib.name ?? s.name ?? s.lib,
        author: lib.author ?? null,
        licence: lib.licenceName ?? lib.licence ?? s.licence ?? "unknown",
        sourceUrl: lib.homepage ?? null,
        repo: lib.github?.repo ?? lib.repo ?? null,
      },
      items,
    };
  }
  manifest.totals = {
    passed,
    failed,
    libraries: Object.values(manifest.libraries).filter((l) => Object.keys(l.items).length).length,
  };
  fs.writeFileSync(path.join(DIST, "manifest.json"), JSON.stringify(manifest));
  fs.writeFileSync(
    path.join(STATUS_DIR, "_progress.json"),
    JSON.stringify({
      ...manifest.totals,
      at: manifest.generatedAt,
      elapsedMin: Math.round((Date.now() - started) / 60000),
    }),
  );
  return manifest.totals;
}

// ---------------------------------------------------------------------------------------------
async function main() {
  if (flag("manifest")) return log(writeManifest());
  const only = typeof flag("only") === "string" ? flag("only").split(",").filter(Boolean) : null;
  const all = loadLibraries();
  const libs = selectLibraries(all, { only });
  if (!only && all.length > 0 && libs.length === 0) {
    throw new Error(
      `Registry dump has ${all.length} libraries, but 0 matched preview eligibility (adapter=registry, previewable=true, ingest.status=ok, framework=react).`,
    );
  }
  const clean = args.includes("--clean") || process.env.CI === "true";
  const phases = typeof flag("phase") === "string" ? [flag("phase")] : ["hero", "full"];
  log(
    `${libs.length} libraries · phases ${phases.join(" → ")} · ${WORKERS} workers${clean ? " · clean" : ""}`,
  );
  const gate = new Gate(DIST);
  await gate.start();
  const bySlug = new Map(libs.map((l) => [l.slug, l]));
  proxy = await startRegistryProxy((slug) => {
    const lib = bySlug.get(slug);
    if (!lib) return null;
    lib.ownItems ??= new Set(loadItems(slug).map((it) => it.name));
    return lib;
  });
  const runLibPhase = async (lib, phase) => {
    try {
      await processLibrary(lib, phase, gate);
    } catch (error) {
      log(`✖ ${lib.slug} [${phase}] crashed: ${error.stack?.split("\n").slice(0, 2).join(" ")}`);
      const s = readStatus(lib.slug);
      s.libraryStatus = "failed";
      s.symptom = `pipeline crash: ${String(error.message).slice(0, 120)}`;
      s.phases[phase] = { done: true, crashed: true, at: new Date().toISOString() };
      writeStatus(s);
    }
  };
  try {
    if (clean) {
      // CI / --clean mode: finish all phases for one library, then delete its `.work/<slug>` dir so
      // peak disk stays bounded to ~WORKERS sandboxes instead of growing to tens of GB.
      const queue = [...libs];
      let n = 0;
      await Promise.all(
        Array.from({ length: WORKERS }, async () => {
          while (queue.length) {
            const lib = queue.shift();
            for (const phase of phases) await runLibPhase(lib, phase);
            const proj = new LibraryProject(lib, readOverride(lib.slug));
            fs.rmSync(proj.dir, { recursive: true, force: true });
            if (++n % 4 === 0) log(`manifest`, writeManifest());
          }
        }),
      );
      log(`all phases finished`, writeManifest());
    } else {
      for (const phase of phases) {
        const queue = [...libs];
        let n = 0;
        await Promise.all(
          Array.from({ length: WORKERS }, async () => {
            while (queue.length) {
              const lib = queue.shift();
              await runLibPhase(lib, phase);
              if (++n % 4 === 0) log(`manifest`, writeManifest());
            }
          }),
        );
        log(`phase ${phase} finished`, writeManifest());
      }
    }
  } finally {
    await gate.stop();
    await proxy?.close();
  }
  log(`done in ${Math.round((Date.now() - started) / 60000)} min`, writeManifest());
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
