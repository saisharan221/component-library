import { compareSets, libraries, preview, previews, previewsFor, licenceLabel, compact } from "@/lib/catalog";
import { renderOg, thumbData, type OgCard } from "@/lib/og";
import { SITE_TAGLINE } from "../../../../../site.config.ts";

// One PNG per compare page and per previewed library, plus the home and a default.
export function getStaticPaths() {
  const paths: { params: { slug: string }; props: { kind: string; key?: string } }[] = [
    { params: { slug: "index" }, props: { kind: "home" } },
    { params: { slug: "default" }, props: { kind: "default" } },
  ];
  for (const s of compareSets()) paths.push({ params: { slug: `compare/${s.type}` }, props: { kind: "compare", key: s.type } });
  for (const l of libraries()) if (previewsFor(l.slug).length) paths.push({ params: { slug: `libraries/${l.slug}` }, props: { kind: "library", key: l.slug } });
  return paths;
}

const thumbsOf = async (rels: string[]) => (await Promise.all(rels.slice(0, 4).map(thumbData))).filter((x): x is string => Boolean(x));

export async function GET({ props }: { props: { kind: string; key?: string } }) {
  let card: OgCard;
  if (props.kind === "compare") {
    const s = compareSets().find((x) => x.type === props.key)!;
    const entries = s.entries.map((id) => preview(id)!).filter(Boolean);
    card = { eyebrow: "Compare live", title: s.label, sub: `${entries.length} libraries, side by side`, thumbs: await thumbsOf(entries.map((p) => p.cards.light)) };
  } else if (props.kind === "library") {
    const l = libraries().find((x) => x.slug === props.key)!;
    const list = previewsFor(l.slug);
    card = { eyebrow: licenceLabel(l), title: l.name, sub: `${list.length} live previews${l.itemCount ? ` · ${compact(l.itemCount)} items` : ""}`, thumbs: await thumbsOf(list.map((p) => p.cards.light)) };
  } else if (props.kind === "home") {
    const all = previews();
    const seen = new Set<string>();
    const spread = all.filter((p) => p.adapter !== "html" && !seen.has(p.lib) && seen.add(p.lib));
    card = { eyebrow: `${all.length.toLocaleString("en")} live previews`, title: "Every component, compared side by side.", sub: undefined, thumbs: await thumbsOf(spread.map((p) => p.cards.light)) };
  } else {
    card = { eyebrow: "UI components", title: SITE_TAGLINE };
  }
  return new Response(new Uint8Array(await renderOg(card)), { headers: { "content-type": "image/png" } });
}
