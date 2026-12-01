import MiniSearch from "minisearch";
import { compareSets, libraries, previews, taxonomy, typeLabel, ADAPTER_LABEL, previewUrl } from "@/lib/catalog";
import { SEARCH_OPTIONS, type SearchDoc } from "@/lib/search";

// Prebuilt MiniSearch index, loaded lazily by the ⌘K menu on first open.
export async function GET() {
  const docs: SearchDoc[] = [];
  const setTypes = new Set(compareSets().map((s) => s.type));
  for (const s of compareSets()) {
    docs.push({ id: `compare:${s.type}`, kind: "compare", title: `${s.label}`, sub: `${s.entries.length} live, side by side`, url: `/compare/${s.type}`, keywords: `${s.type.replace(/-/g, " ")} compare comparison ${s.label}`, boost: 3 });
  }
  const previewTypes = new Set(previews().map((p) => p.componentType));
  for (const t of taxonomy()) {
    if (setTypes.has(t.type) || !previewTypes.has(t.type)) continue;
    docs.push({ id: `type:${t.type}`, kind: "compare", title: t.label, sub: `${t.libraryCount} libraries`, url: `/components/${t.type}`, keywords: t.type.replace(/-/g, " "), boost: 1 });
  }
  for (const l of libraries()) {
    docs.push({ id: `lib:${l.slug}`, kind: "library", title: l.name, sub: [ADAPTER_LABEL[l.adapter], l.itemCount ? `${l.itemCount} items` : null].filter(Boolean).join(" · "), url: `/libraries/${l.slug}`, keywords: `${l.slug} ${l.namespace ?? ""} ${l.package ?? ""} ${l.author ?? ""}`, boost: l.featured ? 2 : 1 });
  }
  for (const p of previews()) {
    docs.push({ id: `c:${p.id}`, kind: "component", title: p.title, sub: `${p.credit.library} · ${typeLabel(p.componentType)}`, url: `/c/${p.id}`, keywords: `${p.componentType.replace(/-/g, " ")} ${p.item.replace(/-/g, " ")} ${p.credit.library}`, thumb: previewUrl(p.cards.dark), boost: 1 });
  }
  for (const [title, url, kw] of [
    ["Methodology", "/about/methodology", "how previews are built inclusion licence ordering"],
    ["Opt out or correct an entry", "/about/opt-out", "remove claim author"],
    ["Blog", "/blog", "posts articles"],
    ["All compare pages", "/compare", "compare"],
    ["All libraries", "/libraries", "libraries directory"],
  ]) docs.push({ id: `page:${url}`, kind: "page", title, sub: "", url, keywords: kw, boost: 1 });

  const index = new MiniSearch<SearchDoc>(SEARCH_OPTIONS);
  index.addAll(docs);
  return new Response(JSON.stringify({ index: index.toJSON(), count: docs.length }), { headers: { "content-type": "application/json" } });
}
