import { useEffect, useRef, useState } from "react";
import type { CompareEntry } from "@/lib/compare-types";
import { bundleSource, type SourceFile } from "@/lib/credit";
import { copyText, shortlist, toast } from "@/lib/store";
import { button, iconButton } from "@/lib/styles";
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
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5">
        <code className="min-w-0 flex-1 truncate rounded-[11px] bg-stage px-3 py-2.5 font-mono text-[12px] text-fg-muted shadow-[inset_0_0_0_1px_var(--line)]" title={e.install}>{e.install}</code>
        <button type="button" className={iconButton(picked ? "secondary" : "ghost", "md", picked ? "text-star" : "")} aria-pressed={picked} aria-label={picked ? "Remove from shortlist" : "Shortlist"} onClick={() => toast(shortlist.toggle(e.id) ? "Shortlisted" : "Removed", "ok")}>
          <Icon name="star" size={16} filled={picked} />
        </button>
      </div>
      <div className="relative flex" ref={menuRef}>
        <button type="button" className={button("primary", "md", "flex-1 rounded-r-none")} disabled={busy} onClick={primary}>
          <Icon name={e.adapter === "html" ? "code" : "terminal"} size={15} />
          {e.adapter === "html" ? "Copy HTML" : "Copy install"}
        </button>
        <button type="button" className={button("primary", "md", "rounded-l-none border-l border-primary-fg/15 px-2.5")} aria-label="More copy options" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          <Icon name="chevronDown" size={15} />
        </button>
        {menu && (
          <div role="menu" className="absolute top-11 right-0 left-0 z-20 rounded-[14px] bg-bg-raised p-1.5 shadow-[var(--shadow-pop)] animate-[pop-in_0.15s_var(--ease-out)]">
            {e.adapter !== "html" && (
              <button type="button" role="menuitem" className="flex h-9 w-full items-center gap-2 rounded-[10px] px-2.5 text-sm text-fg-muted hover:bg-surface-2 hover:text-fg" onClick={() => { setMenu(false); withFiles((f) => copyText(bundleSource(credit, f, lang), "Code copied with credit")); }}>
                <Icon name="code" size={15} />Copy code
              </button>
            )}
            <button type="button" role="menuitem" className="flex h-9 w-full items-center gap-2 rounded-[10px] px-2.5 text-sm text-fg-muted hover:bg-surface-2 hover:text-fg" onClick={() => { setMenu(false); withFiles((f) => copyText(forClaude(f), "Prompt copied for Claude")); }}>
              <Icon name="sparkle" size={15} />Copy for Claude
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
