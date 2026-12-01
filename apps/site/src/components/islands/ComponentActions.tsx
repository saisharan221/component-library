import { useEffect, useRef, useState } from "react";
import type { CompareEntry } from "@/lib/compare-types";
import { bundleSource, type SourceFile } from "@/lib/credit";
import { copyText, shortlist, toast } from "@/lib/store";
import { button, iconButton, menuItem } from "@/lib/styles";
import { Icon } from "./Icon";

/** Primary actions on a component page: Copy install, Copy code, Copy for Claude, Shortlist. */
export default function ComponentActions({ entry: e, previewOrigin }: { entry: CompareEntry; previewOrigin: string }) {
  const ids = shortlist.use();
  const picked = ids.includes(e.id);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (ev: Event) => !menuRef.current?.contains(ev.target as Node) && setMenu(false);
    const esc = (ev: KeyboardEvent) => ev.key === "Escape" && setMenu(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [menu]);
  const credit = { library: e.library, author: e.author, licence: e.licence, source: e.homepage, item: e.title };
  const lang = e.adapter === "html" ? "html" : "js";

  const files = async () => ((await (await fetch(`${previewOrigin}/${e.sourceFile}`)).json()) as { files: SourceFile[] }).files;
  const withFiles = async (fn: (f: SourceFile[]) => Promise<unknown> | unknown) => {
    setBusy(true);
    try {
      await fn(await files());
    } catch {
      toast("Couldn't load the code.");
    } finally {
      setBusy(false);
    }
  };
  const forClaude = (f: SourceFile[]) =>
    [
      `Add the "${e.title}" component from ${e.library}${e.author ? ` (by ${e.author})` : ""} to this project.`,
      `Licence: ${e.licence}. Keep the credit header at the top of each file.`,
      e.adapter === "html" ? "It is plain HTML/CSS." : `Preferred install: ${e.install}`,
      "If the install command can't run here, create these files instead:",
      "",
      bundleSource(credit, f, lang),
    ].join("\n");

  const primary = () => (e.adapter === "html" ? withFiles((f) => copyText(bundleSource(credit, f, "html"), "HTML copied with credit")) : copyText(e.install, "Install command copied"));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-full bg-surface px-4 py-3 font-mono text-xs text-fg-muted" title={e.install}>{e.install}</code>
        <button type="button" className={iconButton("secondary", "md", picked ? "text-star" : "")} aria-pressed={picked} aria-label={picked ? "Remove from shortlist" : "Shortlist"} data-tip={picked ? "Shortlisted" : "Shortlist"} onClick={() => toast(shortlist.toggle(e.id) ? "Shortlisted" : "Removed", "ok")}>
          <Icon name="star" size={16} filled={picked} />
        </button>
      </div>
      <div className="relative flex gap-2" ref={menuRef}>
        <button type="button" className={button("accent", "lg", "flex-1")} disabled={busy} onClick={primary}>
          <Icon name={e.adapter === "html" ? "code" : "terminal"} size={16} />
          {e.adapter === "html" ? "Copy HTML" : "Copy install"}
        </button>
        <button type="button" className={iconButton("secondary", "lg")} aria-label="More copy options" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          <Icon name="chevronDown" size={16} className={`transition-transform duration-200 ${menu ? "rotate-180" : ""}`} />
        </button>
        {menu && (
          <div role="menu" className="absolute top-14 right-0 left-0 z-20 rounded-tile bg-bg-raised p-1.5 shadow-pop animate-[pop-in_0.15s_var(--ease-out)]">
            {e.adapter !== "html" && (
              <button type="button" role="menuitem" className={menuItem} onClick={() => { setMenu(false); withFiles((f) => copyText(bundleSource(credit, f, lang), "Code copied with credit")); }}>
                <Icon name="code" size={15} />Copy code
              </button>
            )}
            <button type="button" role="menuitem" className={menuItem} onClick={() => { setMenu(false); withFiles((f) => copyText(forClaude(f), "Prompt copied for Claude")); }}>
              <Icon name="sparkle" size={15} />Copy for Claude
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
