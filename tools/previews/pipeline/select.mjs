// 03.3 Selection and order: which libraries and which of their items get previews.
export { loadItems, loadLibraries } from "./data.mjs";

export const MAX_LIBRARIES = Number(process.env.PREVIEW_MAX_LIBRARIES ?? 150);
export const MAX_ITEMS = 25;
// Visual types for the second hero compare page, in order of preference.
export const VISUAL_TYPES = ["text-effect", "button", "background"];
// Items that are code, not something to look at.
const NOT_VISUAL = new Set([
  "registry:hook",
  "registry:lib",
  "registry:file",
  "registry:style",
  "registry:theme",
  "registry:font",
  "registry:item",
  "registry:base",
]);

/**
 * Registry items plus the override's `composed` demos. A composed demo is documented usage that
 * the registry has no single item for (shadcn's date range picker is calendar + popover + button):
 * it becomes a demo item of its own type, installed by adding `items` one by one.
 *   "composed": { "date-range-picker": { "type": "date-range-picker", "title": "…", "items": [...] } }
 * A registry item with the same name wins, so a library that later ships one is not shadowed.
 */
export function withComposedItems(items, composed = {}) {
  const names = new Set(items.map((it) => it.name));
  const extra = Object.entries(composed)
    .filter(([name, c]) => !names.has(name) && c?.type && c.items?.length)
    .map(([name, c]) => ({
      name,
      title: c.title ?? null,
      description: c.description ?? null,
      type: "registry:example",
      role: "demo",
      componentType: c.type,
      composedOf: [...c.items],
    }));
  return [...items, ...extra];
}

export function isEligibleLibrary(l) {
  return (
    l.adapter === "registry" &&
    Boolean(l.previewable) &&
    l.ingest?.status === "ok" &&
    l.framework === "react"
  );
}

export function selectLibraries(libraries, { only = null } = {}) {
  const eligible = libraries
    .filter(isEligibleLibrary)
    .sort(
      (a, b) =>
        Number(b.featured) - Number(a.featured) ||
        (b.ranking?.score ?? 0) - (a.ranking?.score ?? 0) ||
        a.name.localeCompare(b.name),
    );
  if (only) {
    const want = new Set(only);
    return eligible.filter((l) => want.has(l.slug));
  }
  return eligible.slice(0, MAX_LIBRARIES);
}

const OTHER_FRAMEWORK =
  /(^|-)(vue|svelte|angular|solid|astro|vanilla|html|js-css|ts-css|js-tw)(-|$)/i;
const isPaid = (it) =>
  /\b(pro|premium|paid)\b/i.test(`${it.name} ${it.title ?? ""}`) ||
  (it.categories ?? []).some((c) => /pro|premium|paid/i.test(c));

// Prefer canonical demos: "<type>-demo" beats "date-picker-with-range-demo-3".
function rank(it) {
  const canonical =
    it.name === `${it.componentType}-demo` || it.name === it.componentType
      ? 0
      : it.name.endsWith("-demo")
        ? 1
        : 2;
  return (it.role === "demo" ? 0 : it.role === "ui" ? 10 : 20) + canonical + it.name.length / 100;
}

/**
 * Items for one library. phase "hero": one date picker + one visual type. phase "full": up to
 * MAX_ITEMS, starting with `prefer` (items with a hand-written demo in overrides/<lib>.json), so a
 * library's curated demos are never crowded out by bare components.
 */
export function selectItems(_lib, items, { phase, skip = [], prefer = [] }) {
  const pool = items.filter(
    (it) =>
      !NOT_VISUAL.has(it.type) &&
      it.role !== "style" &&
      !skip.includes(it.name) &&
      !isPaid(it) &&
      !OTHER_FRAMEWORK.test(it.name),
  );
  const byType = (type, roles) =>
    pool
      .filter((it) => it.componentType === type && roles.includes(it.role))
      .sort((a, b) => rank(a) - rank(b));

  const hero = [];
  const datePicker = byType("date-picker", ["demo", "ui", "block"])[0];
  if (datePicker) hero.push(datePicker);
  // A demo of any visual type beats a bare ui component (those often need props to render).
  const visual =
    VISUAL_TYPES.map((t) => byType(t, ["demo"])[0]).find(Boolean) ??
    VISUAL_TYPES.map((t) => byType(t, ["ui"])[0]).find(Boolean);
  if (visual) hero.push(visual);
  if (phase === "hero") return hero;

  const chosen = new Map(hero.map((it) => [it.name, it]));
  const add = (list) => {
    for (const it of list) {
      if (chosen.size >= MAX_ITEMS) return;
      if (!chosen.has(it.name)) chosen.set(it.name, it);
    }
  };
  const preferred = new Set(prefer);
  add(pool.filter((it) => preferred.has(it.name)));
  const typedDemos = pool
    .filter((it) => it.role === "demo" && it.componentType !== "other")
    .sort((a, b) => rank(a) - rank(b));
  // One demo per type first (breadth across compare pages), then the rest.
  const seenTypes = new Set([...chosen.values()].map((it) => it.componentType));
  add(
    typedDemos.filter((it) => !seenTypes.has(it.componentType) && seenTypes.add(it.componentType)),
  );
  // Typed ui items for types that have no demo (common for visual effects).
  add(
    pool.filter(
      (it) =>
        it.role === "ui" &&
        it.componentType !== "other" &&
        !seenTypes.has(it.componentType) &&
        seenTypes.add(it.componentType),
    ),
  );
  add(typedDemos);
  add(pool.filter((it) => it.role === "demo"));
  add(pool.filter((it) => it.role === "block"));
  // Libraries that ship no demos at all (only ui items): try every ui item; the gate rejects any
  // that render nothing without props.
  if (!pool.some((it) => it.role === "demo")) add(pool.filter((it) => it.role === "ui"));
  return [...chosen.values()];
}
