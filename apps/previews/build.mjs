// Prototype preview builder: one isolated Vite project per library, installed via the
// shadcn CLI, built into a single self-contained HTML file per component, plus measured facts.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const root = path.dirname(new URL(import.meta.url).pathname);
const template = path.join(root, "template");
const work = path.join(root, ".work");
const dist = path.join(root, "dist");

const entries = JSON.parse(fs.readFileSync(path.join(root, "entries.json"), "utf8"));
const only = process.argv[2];

const listFiles = (dir) =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => !f.includes("node_modules"))
    : [];

function exportName(source) {
  const named = source.match(/export\s+(?:default\s+)?function\s+([A-Z]\w*)/);
  if (named) return { name: named[1], isDefault: /export\s+default\s+function/.test(source) };
  const constExport = source.match(/export\s+const\s+([A-Z]\w*)/);
  if (constExport) return { name: constExport[1], isDefault: false };
  if (/export\s+default/.test(source)) return { name: "Demo", isDefault: true };
  throw new Error("no component export found");
}

// Lets the compare page open/close every preview at once. Sandboxed cross-origin iframes
// only accept postMessage, so each preview listens and clicks its own trigger.
const bridge = `
function findTrigger(): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>('[aria-haspopup]:not([disabled])') ??
    document.querySelector<HTMLElement>('button[aria-expanded="false"]') ??
    document.querySelector<HTMLElement>("main button")
  );
}
// Report the real content height (portals included) so the compare tile can fit it.
let lastHeight = 0;
let pending = false;
function reportHeight() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    let bottom = 0;
    for (const el of document.body.querySelectorAll("*")) {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height || rect.bottom <= bottom) continue;
      // Backdrops and positioners span the whole frame; they are not content.
      if (rect.height >= window.innerHeight * 0.9) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.opacity === "0") continue;
      bottom = rect.bottom;
    }
    const height = Math.ceil(bottom + window.scrollY);
    if (Math.abs(height - lastHeight) > 2) {
      lastHeight = height;
      window.parent.postMessage({ type: "cmp:height", height }, "*");
    }
  });
}
new MutationObserver(reportHeight).observe(document.body, { subtree: true, childList: true, attributes: true });
new ResizeObserver(reportHeight).observe(document.documentElement);
window.addEventListener("load", reportHeight);
document.addEventListener("transitionend", reportHeight, true);
document.addEventListener("animationend", reportHeight, true);

window.addEventListener("message", (event) => {
  if (event.source !== window.parent) return;
  const type = event.data?.type;
  if (type === "cmp:open") {
    const trigger = findTrigger();
    if (trigger && trigger.getAttribute("aria-expanded") !== "true") trigger.click();
  } else if (type === "cmp:close") {
    const target = document.activeElement ?? document.body;
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
  }
});
`;

const PRIMITIVES = [
  ["@radix-ui", "Radix UI"],
  ["radix-ui", "Radix UI"],
  ["@base-ui", "Base UI"],
  ["react-aria", "React Aria"],
  ["@ark-ui", "Ark UI"],
];
const DATE_LIBS = [
  ["react-day-picker", "react-day-picker"],
  ["@internationalized/date", "@internationalized/date"],
  ["date-fns", "date-fns"],
  ["dayjs", "dayjs"],
];

function measure(dir, installedFiles) {
  const templatePkg = JSON.parse(fs.readFileSync(path.join(template, "package.json"), "utf8"));
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
  const before = new Set(Object.keys({ ...templatePkg.dependencies, ...templatePkg.devDependencies }));
  const addedDeps = Object.keys(pkg.dependencies ?? {}).filter((d) => !before.has(d));
  const sources = installedFiles
    .filter((f) => /\.(t|j)sx?$/.test(f))
    .map((f) => fs.readFileSync(path.join(dir, "src", f), "utf8"))
    .join("\n");
  const hits = (table) => [...new Set(table.filter(([needle]) => sources.includes(`"${needle}`) || sources.includes(`'${needle}`)).map(([, label]) => label))];
  return {
    primitives: hits(PRIMITIVES),
    dateLibs: hits(DATE_LIBS),
    npmDependencies: addedDeps,
    filesInstalled: installedFiles.length,
  };
}

const facts = fs.existsSync(path.join(dist, "facts.json"))
  ? JSON.parse(fs.readFileSync(path.join(dist, "facts.json"), "utf8"))
  : {};

for (const entry of entries) {
  if (only && entry.lib !== only) continue;
  const dir = path.join(work, entry.lib);
  console.log(`\n=== ${entry.lib}: ${entry.item}`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  execFileSync("cp", ["-cR", template, dir]); // APFS clone, so node_modules is cheap

  const config = JSON.parse(fs.readFileSync(path.join(dir, "components.json"), "utf8"));
  config.registries = { [entry.namespace]: entry.registryUrl };
  fs.writeFileSync(path.join(dir, "components.json"), JSON.stringify(config, null, 2));

  const before = new Set(listFiles(path.join(dir, "src")));
  execFileSync("npx", ["--yes", "shadcn@latest", "add", entry.item, "--yes", "--overwrite"], {
    cwd: dir,
    stdio: ["ignore", "inherit", "inherit"],
  });
  const installed = listFiles(path.join(dir, "src")).filter(
    (f) => !before.has(f) && fs.statSync(path.join(dir, "src", f)).isFile(),
  );
  const added = installed.filter((f) => /\.(t|j)sx$/.test(f));
  const demoFile = added.find((f) => /demo/i.test(path.basename(f))) ?? added.find((f) => /example/i.test(f));
  if (!demoFile) throw new Error(`no demo file among: ${added.join(", ")}`);
  const { name, isDefault } = exportName(fs.readFileSync(path.join(dir, "src", demoFile), "utf8"));
  const importPath = "./" + demoFile.replace(/\.(t|j)sx$/, "");

  // Some libraries ship their own stylesheet and must not get shadcn's theme on top.
  if (entry.indexCss) fs.writeFileSync(path.join(dir, "src/index.css"), entry.indexCss);

  fs.writeFileSync(
    path.join(dir, "src/main.tsx"),
    `import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import ${isDefault ? name : `{ ${name} }`} from "${importPath}";
${bridge}
// The iframe is taller than the content; paint the whole document in the library's own background.
document.documentElement.classList.add("bg-background");
document.body.classList.add("bg-background", "text-foreground");
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <main className="flex items-start justify-center bg-background p-8 text-foreground">
      <${name} />
    </main>
  </StrictMode>,
);
`,
  );

  const out = path.join(work, entry.lib, "out");
  execFileSync("npx", ["vite", "build", "--logLevel", "warn"], {
    cwd: dir,
    env: { ...process.env, OUT_DIR: out },
    stdio: ["ignore", "inherit", "inherit"],
  });
  fs.mkdirSync(path.join(dist, entry.lib), { recursive: true });
  const target = path.join(dist, entry.lib, `${entry.component}.html`);
  fs.copyFileSync(path.join(out, "index.html"), target);
  const html = fs.readFileSync(target);

  facts[entry.lib] = {
    ...measure(dir, installed),
    previewKB: Math.round(html.length / 1024),
    previewGzipKB: Math.round(zlib.gzipSync(html).length / 1024),
    demoFile,
    builtAt: new Date().toISOString(),
  };
  console.log(`built ${path.relative(root, target)}`, facts[entry.lib]);
}

fs.writeFileSync(path.join(dist, "facts.json"), JSON.stringify(facts, null, 2));
// The site reads facts same-origin; in production this becomes build-time data in Astro.
fs.writeFileSync(path.join(root, "site", "facts.json"), JSON.stringify({ entries, facts }, null, 2));
