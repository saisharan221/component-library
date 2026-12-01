import { ADAPTER_LABEL, library, licenceLabel, logoUrl, type Preview } from "./catalog";
import type { CompareEntry } from "./compare-types";
import { plural } from "./compare-types";

export function toEntry(p: Preview): CompareEntry {
  const lib = library(p.lib);
  return {
    id: p.id,
    lib: p.lib,
    item: p.item,
    title: p.title,
    library: p.credit.library,
    libraryUrl: `/libraries/${p.lib}`,
    componentUrl: `/c/${p.id}`,
    homepage: p.credit.sourceUrl,
    author: p.credit.author,
    licence: lib ? licenceLabel(lib) : p.credit.licence,
    adapter: p.adapter,
    adapterLabel: ADAPTER_LABEL[p.adapter],
    facts: p.facts,
    sizeKB: p.size?.incrementalGzipKB ?? p.size?.totalGzipKB ?? null,
    install: p.install,
    path: p.path,
    sourceFile: p.sourceFile,
    thumbs: p.thumbs,
    height: p.height,
    featured: lib?.featured ?? false,
    autoOpen: p.autoOpen,
    tone: p.tone,
    logo: logoUrl(p.lib),
  };
}

const count = <T,>(items: T[], key: (x: T) => string[]) => {
  const m = new Map<string, number>();
  for (const it of items) for (const k of new Set(key(it))) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};

/** "About this comparison": short factual lines derived from the measured data, no opinions. */
export function aboutLines(entries: CompareEntry[], label: string): string[] {
  const n = entries.length;
  const lines: string[] = [];
  const adapters = count(entries, (e) => [e.adapterLabel]);
  lines.push(`${plural(n, `${label.toLowerCase()}`)} from ${plural(new Set(entries.map((e) => e.lib)).size, "library")}, each rendered from its own source in its own default styling${adapters.length > 1 ? ` (${adapters.map(([a, c]) => `${c} ${a}`).join(", ")})` : ""}.`);
  const prims = count(entries, (e) => e.facts.primitives);
  const none = entries.filter((e) => !e.facts.primitives.length).length;
  if (prims.length) lines.push(`${prims.map(([p, c]) => `${c} of ${n} build on ${p}`).join("; ")}${none ? `; ${none} use no headless primitive` : ""}.`);
  const engines = count(entries, (e) => e.facts.engines);
  if (engines.length) lines.push(`Most used engines: ${engines.slice(0, 3).map(([p, c]) => `${p} (${c})`).join(", ")}.`);
  const files = entries.map((e) => e.facts.filesAdded).filter((x) => x > 0);
  const pkgs = entries.map((e) => e.facts.packages.length);
  if (files.length) lines.push(`Files added range from ${Math.min(...files)} to ${Math.max(...files)}; extra npm packages from ${Math.min(...pkgs)} to ${Math.max(...pkgs)}.`);
  const sizes = entries.map((e) => e.sizeKB).filter((x): x is number => Boolean(x)).sort((a, b) => a - b);
  if (sizes.length > 2) lines.push(`Preview payload (gzipped, beyond shared vendor code) runs from ${sizes[0]} KB to ${sizes.at(-1)} KB, median ${sizes[Math.floor(sizes.length / 2)]} KB.`);
  const taller = entries.filter((e) => e.height.phone > e.height.desktop * 1.3).length;
  if (taller) lines.push(`${taller} of ${n} grow noticeably taller at phone width (390px).`);
  return lines;
}
