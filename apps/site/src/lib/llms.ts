// llms.txt / llms-full.txt: what the site is, every compare page with its facts, top libraries.
import { compareSets, libraries, licenceLabel, preview, previews, previewsFor, ADAPTER_LABEL } from "./catalog";
import { aboutLines, toEntry } from "./compare";
import { SITE_NAME, SITE_TAGLINE, SITE_URL } from "../../../../site.config.ts";

const url = (p: string) => new URL(p, SITE_URL).toString();

export function llms(full: boolean) {
  const sets = compareSets();
  const all = previews();
  const libs = libraries();
  const lines: string[] = [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_TAGLINE} ${all.length} live previews from ${libs.length} UI libraries (shadcn registries, npm packages and HTML kits), each built from its own source and shown in its own styling, with licence and install command. Free, no signup.`,
    "",
    "Facts on every page are measured from each library's published code, not hand-ranked. Ordering: featured, then registry ranking, then name.",
    "",
    "## Compare pages",
    "",
  ];
  for (const s of sets) {
    const entries = s.entries.map((id) => preview(id)!).filter(Boolean).map(toEntry);
    lines.push(`### [${s.label}](${url(`/compare/${s.type}`)})`, "");
    for (const f of aboutLines(entries, s.label).slice(0, full ? 8 : 4)) lines.push(`- ${f}`);
    if (full) {
      lines.push("", "Entries:");
      for (const e of entries) lines.push(`- ${e.library}: ${e.title} (${e.adapterLabel}, ${e.licence}). Install: \`${e.install}\`. Built on: ${e.facts.primitives.join(", ") || "no headless primitive"}. ${url(e.componentUrl)}`);
    }
    lines.push("");
  }
  const top = libs
    .map((l) => ({ l, n: previewsFor(l.slug).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || a.l.name.localeCompare(b.l.name))
    .slice(0, full ? 200 : 40);
  lines.push("## Libraries with live previews", "");
  for (const { l, n } of top) lines.push(`- [${l.name}](${url(`/libraries/${l.slug}`)}): ${n} live previews, ${ADAPTER_LABEL[l.adapter]}, ${licenceLabel(l)}${l.description ? `. ${l.description.replace(/\s+/g, " ").slice(0, full ? 240 : 120)}` : ""}`);
  lines.push("", "## About", "", `- [Methodology](${url("/about/methodology")}): inclusion rules, how previews are built, what is measured, licence policy.`, `- [Opt out or correct an entry](${url("/about/opt-out")})`, `- [All libraries](${url("/libraries")}) (${libs.length})`, `- [Blog](${url("/blog")})`, "");
  return lines.join("\n");
}
