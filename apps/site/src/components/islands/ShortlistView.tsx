// /shortlist?items=lib/item,…: the chosen previews side by side. The URL is the source of truth
// when present (so a shared link shows exactly what was sent); otherwise the local shortlist.
import { useEffect, useMemo, useState } from "react";
import type { CompareEntry } from "@/lib/compare-types";
import { copyText, shortlist } from "@/lib/store";
import { button, buttonRow } from "@/lib/styles";
import { Icon } from "./Icon";
import CompareGrid from "./CompareGrid";

export default function ShortlistView({ previewOrigin }: { previewOrigin: string }) {
  const saved = shortlist.use();
  const [all, setAll] = useState<Record<string, CompareEntry> | null>(null);
  useEffect(() => {
    fetch("/shortlist-data.json").then((r) => r.json()).then(setAll);
  }, []);
  const [fromUrl, setFromUrl] = useState<string[] | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!all) return;
    const raw = new URLSearchParams(location.search).get("items");
    const ids = raw ? raw.split(",").map(decodeURIComponent).filter((id) => all[id]) : null;
    if (ids?.length) {
      // A shared link joins the visitor's shortlist, so their tray matches what they see.
      shortlist.replace([...shortlist.get(), ...ids.filter((id) => !shortlist.has(id))]);
      setFromUrl(ids);
    }
    setReady(true);
  }, [all]);

  const ids = useMemo(() => {
    const base = fromUrl ? fromUrl.filter((id) => saved.includes(id)) : saved;
    return all ? base.filter((id) => all[id]) : [];
  }, [fromUrl, saved, all]);

  useEffect(() => {
    if (!ready) return;
    const q = ids.length ? `?items=${ids.map(encodeURIComponent).join(",")}` : "";
    history.replaceState(null, "", `/shortlist${q}`);
  }, [ids, ready]);

  if (!ready || !all) return <p className="py-24 text-center text-sm text-fg-subtle">Loading your shortlist…</p>;
  const entries = ids.map((id) => all[id]);

  if (!entries.length) {
    return (
      <div className="flex flex-col items-center gap-5 rounded-stage bg-surface px-6 py-24 text-center">
        <Icon name="star" size={28} className="text-fg-subtle" />
        <p className="max-w-sm text-ui text-fg-muted">Star components on any compare page to collect them here.</p>
        <a href="/compare" className={button("accent", "lg", "mt-2")}>Browse comparisons<Icon name="arrowRight" size={16} /></a>
      </div>
    );
  }

  const installs = entries.filter((e) => e.adapter !== "html").map((e) => `# ${e.library}: ${e.title} (${e.licence})\n${e.install}`).join("\n\n");
  return (
    <div>
      <div className={`${buttonRow} mb-8`}>
        <button type="button" className={button("primary", "md")} onClick={() => copyText(location.href, "Shortlist link copied")} data-tip="Share these picks">
          <Icon name="link" size={15} />
          Copy link
        </button>
        <button type="button" className={button("secondary", "md")} onClick={() => copyText(installs, `${entries.length} install commands copied`)} disabled={!installs} data-tip="Every install command, with credit">
          <Icon name="terminal" size={15} />
          Copy installs
        </button>
        <button type="button" className={button("ghost", "md", "ml-auto")} onClick={() => shortlist.replace(saved.filter((id) => !ids.includes(id)))}>
          <Icon name="trash" size={15} />
          Clear
        </button>
      </div>
      <CompareGrid entries={entries} typeLabel="Shortlist" previewOrigin={previewOrigin} variant="stage" />
    </div>
  );
}
