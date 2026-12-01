// 03.3 Selection and order: which libraries and which of their items get previews.
import fs from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../..");
const DATA = path.join(ROOT, "packages/registry/data");

export const MAX_LIBRARIES = Number(process.env.PREVIEW_MAX_LIBRARIES ?? 150);
export const MAX_ITEMS = 25;
// Visual types for the second hero compare page, in order of preference.
export const VISUAL_TYPES = ["text-effect", "button", "background"];
// Items that are code, not something to look at.
const NOT_VISUAL = new Set(["registry:hook", "registry:lib", "registry:file", "registry:style", "registry:theme", "registry:font", "registry:item", "registry:base"]);

export function loadLibraries() {
  return JSON.parse(fs.readFileSync(path.join(DATA, "libraries.json"), "utf8"));
}
export function loadItems(slug) {
  const file = path.join(DATA, "items", `${slug}.json`);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
}

export function selectLibraries(libraries) {
  return libraries
    .filter((l) => l.adapter === "registry" && l.previewable && l.ingest?.status === "ok" && l.framework === "react")
    .sort((a, b) => Number(b.featured) - Number(a.featured) || (b.ranking?.score ?? 0) - (a.ranking?.score ?? 0) || a.name.localeCompare(b.name))
    .slice(0, MAX_LIBRARIES);
}

const OTHER_FRAMEWORK = /(^|-)(vue|svelte|angular|solid|astro|vanilla|html|js-css|ts-css|js-tw)(-|$)/i;
const isPaid = (it) => /\b(pro|premium|paid)\b/i.test(`${it.name} ${it.title ?? ""}`) || (it.categories ?? []).some((c) => /pro|premium|paid/i.test(c));

// Prefer canonical demos: "<type>-demo" beats "date-picker-with-range-demo-3".
function rank(it) {
  const canonical = it.name === `${it.componentType}-demo` || it.name === it.componentType ? 0 : it.name.endsWith("-demo") ? 1 : 2;
  return (it.role === "demo" ? 0 : it.role === "ui" ? 10 : 20) + canonical + it.name.length / 100;
}

/** Items for one library. phase "hero": one date picker + one visual type. phase "full": up to MAX_ITEMS. */
export function selectItems(lib, items, { phase, skip = [] }) {
  const pool = items.filter((it) => !NOT_VISUAL.has(it.type) && it.role !== "style" && !skip.includes(it.name) && !isPaid(it) && !OTHER_FRAMEWORK.test(it.name));
  const byType = (type, roles) => pool.filter((it) => it.componentType === type && roles.includes(it.role)).sort((a, b) => rank(a) - rank(b));

  const hero = [];
  const datePicker = byType("date-picker", ["demo", "ui", "block"])[0];
  if (datePicker) hero.push(datePicker);
  // A demo of any visual type beats a bare ui component (those often need props to render).
  const visual = VISUAL_TYPES.map((t) => byType(t, ["demo"])[0]).find(Boolean) ?? VISUAL_TYPES.map((t) => byType(t, ["ui"])[0]).find(Boolean);
  if (visual) hero.push(visual);
  if (phase === "hero") return hero;

  const chosen = new Map(hero.map((it) => [it.name, it]));
  const add = (list) => {
    for (const it of list) {
      if (chosen.size >= MAX_ITEMS) return;
      if (!chosen.has(it.name)) chosen.set(it.name, it);
    }
  };
  const typedDemos = pool.filter((it) => it.role === "demo" && it.componentType !== "other").sort((a, b) => rank(a) - rank(b));
  // One demo per type first (breadth across compare pages), then the rest.
  const seenTypes = new Set([...chosen.values()].map((it) => it.componentType));
  add(typedDemos.filter((it) => !seenTypes.has(it.componentType) && seenTypes.add(it.componentType)));
  // Typed ui items for types that have no demo (common for visual effects).
  add(pool.filter((it) => it.role === "ui" && it.componentType !== "other" && !seenTypes.has(it.componentType) && seenTypes.add(it.componentType)));
  add(typedDemos);
  add(pool.filter((it) => it.role === "demo"));
  add(pool.filter((it) => it.role === "block"));
  // Libraries that ship no demos at all (only ui items): try every ui item; the gate rejects any
  // that render nothing without props.
  if (!pool.some((it) => it.role === "demo")) add(pool.filter((it) => it.role === "ui"));
  return [...chosen.values()];
}
