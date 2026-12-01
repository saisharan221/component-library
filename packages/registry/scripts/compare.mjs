// 04.1 Compare sets: for every component type with passing previews from at least 4 libraries,
// pick one entry per library (its most canonical demo), up to 16, mixing adapters.
// Order: featured first, then ranking score, then name. No editorial ranking.
import fs from "node:fs";
import path from "node:path";
import { REPO_ROOT } from "./lib/net.mjs";
import { TYPES, TYPE_LABELS } from "./lib/taxonomy.mjs";

const DATA = path.join(REPO_ROOT, "packages/registry/data");
const MANIFEST = path.join(REPO_ROOT, "apps/previews/dist/manifest.json");
const MIN_LIBRARIES = 4;
const MAX_ENTRIES = 16;
const RESERVED_PER_ADAPTER = 3; // so npm and HTML entries are not crowded out by registries

const libraries = new Map(JSON.parse(fs.readFileSync(path.join(DATA, "libraries.json"), "utf8")).map((l) => [l.slug, l]));
const manifest = JSON.parse(fs.readFileSync(MANIFEST, "utf8"));

const canonicalScore = (item, type) =>
  (item.role === "demo" ? 0 : 10) + (item.name === `${type}-demo` || item.name === type ? 0 : item.name.endsWith("-demo") ? 1 : 2) + item.name.length / 100;
const order = (a, b) => Number(b.lib.featured) - Number(a.lib.featured) || (b.lib.ranking?.score ?? 0) - (a.lib.ranking?.score ?? 0) || a.lib.name.localeCompare(b.lib.name);

const sets = [];
for (const type of TYPES) {
  const perLib = [];
  for (const [slug, m] of Object.entries(manifest.libraries)) {
    const candidates = Object.entries(m.items)
      .filter(([, it]) => it.componentType === type)
      .map(([name, it]) => ({ name, ...it }))
      .sort((a, b) => canonicalScore(a, type) - canonicalScore(b, type));
    if (!candidates.length) continue;
    const lib = libraries.get(slug) ?? { slug, name: m.name, featured: false, ranking: { score: 0 } };
    perLib.push({ id: `${slug}/${candidates[0].name}`, adapter: m.adapter ?? "registry", lib });
  }
  if (perLib.length < MIN_LIBRARIES) continue;
  perLib.sort(order);
  const chosen = new Set();
  for (const adapter of ["npm", "html", "source"]) perLib.filter((e) => e.adapter === adapter).slice(0, RESERVED_PER_ADAPTER).forEach((e) => chosen.add(e));
  for (const e of perLib) if (chosen.size < MAX_ENTRIES) chosen.add(e);
  const entries = perLib.filter((e) => chosen.has(e));
  sets.push({
    type,
    label: TYPE_LABELS[type] ?? type,
    entries: entries.map((e) => e.id),
    adapters: [...new Set(entries.map((e) => e.adapter))],
    libraryCount: entries.length,
    available: perLib.length,
  });
}
sets.sort((a, b) => b.entries.length - a.entries.length || a.type.localeCompare(b.type));
fs.writeFileSync(path.join(DATA, "compare.json"), JSON.stringify({ generatedAt: new Date().toISOString(), sets }, null, 1) + "\n");
console.log(`${sets.length} compare sets`);
for (const s of sets) console.log(`  ${s.type.padEnd(14)} ${String(s.entries.length).padStart(2)} entries · ${s.adapters.join(", ")}${s.available > s.entries.length ? ` (${s.available} available)` : ""}`);
