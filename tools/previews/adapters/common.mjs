// 03.8 shared adapter helpers: status files in the build.mjs shape, the quality gate, sizes, runtime.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { loadLibrary } from "../pipeline/data.mjs";
import { DIST, PREVIEWS, RUNTIME, STATUS_DIR } from "../pipeline/paths.mjs";

export { DIST, loadLibrary, PREVIEWS, RUNTIME, STATUS_DIR };
export const ADAPTERS = path.dirname(fileURLToPath(import.meta.url));
export const WORK = path.join(PREVIEWS, ".work-adapters");
export const TW = path.join(WORK, "tw"); // tool project: tailwind CLI, daisyui, flowbite, esbuild

const stamp = () => new Date().toTimeString().slice(0, 8);
export const log = (...a) => console.log(stamp(), ...a);
export const safeName = (s) => s.replace(/[^a-zA-Z0-9_-]+/g, "-");
export const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));

export const HEAD = () => fs.readFileSync(path.join(RUNTIME, "head.html"), "utf8");

/** bridge.ts compiled to a plain script that starts itself (for static HTML previews). */
export async function bridgeScript() {
  const { transform } = await import(path.join(TW, "node_modules/esbuild/lib/main.js"));
  const ts = fs
    .readFileSync(path.join(RUNTIME, "bridge.ts"), "utf8")
    .replace(/^declare global[\s\S]*?\n}\n/m, "")
    .replace(/export function/, "function");
  const { code } = await transform(`${ts}\nstartBridge();`, {
    loader: "ts",
    format: "iife",
    minify: true,
    target: "es2020",
  });
  return code;
}

/** Gzipped size per page: total (cold) and incremental (assets no other page of the library uses). */
export function measureSizes(libDir) {
  const pdir = path.join(libDir, "p");
  const pages = fs.existsSync(pdir) ? fs.readdirSync(pdir).filter((f) => f.endsWith(".html")) : [];
  const gz = new Map();
  const gzOf = (rel) => {
    if (!gz.has(rel)) {
      const f = path.join(libDir, rel);
      gz.set(rel, fs.existsSync(f) ? zlib.gzipSync(fs.readFileSync(f)).length : 0);
    }
    return gz.get(rel);
  };
  const closure = (rel, seen) => {
    if (seen.has(rel)) return seen;
    seen.add(rel);
    if (rel.endsWith(".js") && fs.existsSync(path.join(libDir, rel))) {
      const code = fs.readFileSync(path.join(libDir, rel), "utf8");
      for (const m of code.matchAll(/(?:from|import)\s*["']\.\/([^"']+\.(?:js|css))["']/g))
        closure(`assets/${m[1]}`, seen);
    }
    return seen;
  };
  const refs = {};
  for (const page of pages) {
    const html = fs.readFileSync(path.join(pdir, page), "utf8");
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

/** Run fn over items with at most n in flight. */
export async function pool(items, n, fn) {
  const queue = items.map((x, i) => [x, i]);
  const out = [];
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (queue.length) {
        const [x, i] = queue.shift();
        out[i] = await fn(x, i);
      }
    }),
  );
  return out;
}

/**
 * Gate every built page of a library and write its status file in the build.mjs shape.
 * items: [{ name, componentType, title, description, install, facts, sources: [{path, content}] }]
 */
export async function gateAndRecord({
  gate,
  slug,
  adapter,
  items,
  licence,
  notes,
  concurrency = 3,
  started = Date.now(),
  capPassing = Infinity,
}) {
  const lib = loadLibrary(slug);
  const libDir = path.join(DIST, slug);
  fs.mkdirSync(path.join(libDir, "thumbs"), { recursive: true });
  fs.mkdirSync(path.join(libDir, "src"), { recursive: true });
  const sizes = measureSizes(libDir);
  const status = { lib: slug, adapter, name: lib.name ?? slug, licence, phases: {}, items: {} };
  if (notes) status.notes = notes;
  let done = 0;
  await pool(items, concurrency, async (it) => {
    const file = safeName(it.name);
    const rel = `${slug}/p/${file}.html`;
    const base = {
      componentType: it.componentType,
      role: "demo",
      title: it.title,
      description: it.description ?? null,
      phase: "full",
    };
    if (it.failed) {
      status.items[it.name] = { ...base, status: "failed", reason: it.failed };
      return;
    }
    const verdict = await gate.check(rel, path.join(libDir, "thumbs", file));
    if (++done % 25 === 0) log(`  ${slug}: gated ${done}/${items.length}`);
    if (verdict.status !== "passed") {
      status.items[it.name] = {
        ...base,
        status: "failed",
        reason: `gate: ${verdict.reason}`,
        path: rel,
      };
      fs.rmSync(path.join(libDir, "p", `${file}.html`), { force: true }); // failures are excluded
      return;
    }
    fs.writeFileSync(
      path.join(libDir, "src", `${file}.json`),
      JSON.stringify({ item: it.name, files: it.sources }),
    );
    status.items[it.name] = {
      ...base,
      status: "passed",
      reason: null,
      path: rel,
      size: sizes[file],
      height: verdict.height,
      ink: verdict.ink,
      thumbs: {
        light: `${slug}/thumbs/${file}-light.webp`,
        dark: `${slug}/thumbs/${file}-dark.webp`,
        phone: `${slug}/thumbs/${file}-phone.webp`,
      },
      facts: it.facts,
      install: it.install,
      sourceFile: `${slug}/src/${file}.json`,
      gatedAt: new Date().toISOString(),
    };
  });
  // Oversampled sources keep only the first capPassing passing items (in extraction order).
  let kept = 0;
  for (const it of items) {
    const s = status.items[it.name];
    if (s?.status !== "passed" || ++kept <= capPassing) continue;
    const file = safeName(it.name);
    for (const f of [
      `p/${file}.html`,
      `src/${file}.json`,
      `thumbs/${file}-light.webp`,
      `thumbs/${file}-dark.webp`,
      `thumbs/${file}-phone.webp`,
    ])
      fs.rmSync(path.join(libDir, f), { force: true });
    delete status.items[it.name];
  }
  // Sizes again: removing failed pages changes which assets are shared.
  const after = measureSizes(libDir);
  for (const [name, s] of Object.entries(status.items))
    if (s.status === "passed") s.size = after[safeName(name)] ?? s.size;
  const passed = Object.values(status.items).filter((s) => s.status === "passed").length;
  status.libraryStatus = passed ? "ok" : "failed";
  const failures = Object.values(status.items).filter((s) => s.status === "failed");
  if (failures.length) {
    const counts = {};
    for (const f of failures) {
      const k = f.reason
        .replace(/^gate: /, "")
        .replace(/(desktop light|desktop dark|phone): /, "$1: ")
        .slice(0, 70);
      counts[k] = (counts[k] ?? 0) + 1;
    }
    status.symptom = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([r, n]) => `${n}× ${r}`)
      .join("; ");
  }
  status.phases.full = { done: true, at: new Date().toISOString(), ms: Date.now() - started };
  fs.mkdirSync(STATUS_DIR, { recursive: true });
  fs.writeFileSync(path.join(STATUS_DIR, `${slug}.json`), JSON.stringify(status, null, 1));
  log(
    `■ ${slug} [${adapter}] ${passed}/${items.length} passing${status.symptom ? ` (${status.symptom})` : ""}`,
  );
  return status;
}

/** Status for a library that could not be built at all. */
export function recordLibraryFailure(slug, adapter, symptom, licence) {
  const lib = loadLibrary(slug);
  fs.mkdirSync(STATUS_DIR, { recursive: true });
  const status = {
    lib: slug,
    adapter,
    name: lib.name ?? slug,
    licence,
    phases: { full: { done: true, at: new Date().toISOString() } },
    items: {},
    libraryStatus: "failed",
    symptom,
  };
  fs.writeFileSync(path.join(STATUS_DIR, `${slug}.json`), JSON.stringify(status, null, 1));
  log(`✖ ${slug} [${adapter}] ${symptom}`);
}
