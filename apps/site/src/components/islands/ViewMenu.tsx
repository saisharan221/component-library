// One labelled "View" panel for the compare page's secondary settings (preview mode, shortlist only,
// try in my theme), so the toolbar keeps only what people use on every visit.
import { useEffect, useRef, useState } from "react";
import { button, segment, segmented } from "@/lib/styles";
import { Icon } from "./Icon";
import { ThemeControls, type PreviewTheme } from "./ThemePopover";

interface Props {
  mode: "dark" | "light";
  onMode: (m: "dark" | "light") => void;
  only: boolean;
  onOnly: (v: boolean) => void;
  picks: number;
  theme: PreviewTheme | null;
  onTheme: (t: PreviewTheme | null) => void;
}

export default function ViewMenu({ mode, onMode, only, onOnly, picks, theme, onTheme }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // Focus moves into the panel on open and back to the trigger when it closes with Escape.
  useEffect(() => {
    if (open) ref.current?.querySelector<HTMLElement>('[role="dialog"] [aria-checked="true"]')?.focus();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);
  const active = (mode === "dark" ? 1 : 0) + (only ? 1 : 0) + (theme ? 1 : 0);
  return (
    <div ref={ref} className="relative">
      <button ref={triggerRef} type="button" className={button("secondary", "md")} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
        <Icon name="filter" size={15} />
        <span className="max-sm:sr-only">View</span>
        {active > 0 && <span className="font-mono text-xs text-accent tabular-nums">{active}</span>}
        <Icon name="chevronDown" size={14} className={`text-fg-subtle transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div role="dialog" aria-label="View settings" className="absolute right-0 top-11 z-40 w-[300px] space-y-4 rounded-[16px] bg-bg-raised p-4 shadow-[var(--shadow-pop)] animate-[pop-in_0.18s_var(--ease-out)]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium">Previews</span>
            <div className={segmented} role="radiogroup" aria-label="Preview mode">
              {(["dark", "light"] as const).map((m) => (
                <button key={m} type="button" role="radio" aria-checked={mode === m} className={segment(mode === m)} onClick={() => onMode(m)} aria-label={m === "light" ? "Previews in light mode" : "Previews in dark mode"}>
                  <Icon name={m === "dark" ? "moon" : "sun"} size={14} />
                  {m === "dark" ? "Dark" : "Light"}
                </button>
              ))}
            </div>
          </div>
          <label className={`flex items-center justify-between gap-3 text-sm font-medium ${picks || only ? "cursor-pointer text-fg" : "text-fg-subtle"}`}>
            <span>
              Shortlist only <span className="font-mono text-xs text-fg-subtle tabular-nums">{picks}</span>
            </span>
            <input type="checkbox" className="peer sr-only" checked={only} disabled={!picks && !only} onChange={(e) => onOnly(e.target.checked)} aria-label="Shortlist only" />
            <span className="relative h-5 w-9 shrink-0 rounded-full bg-surface-3 transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-accent after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-fg after:transition-transform peer-checked:after:translate-x-4" />
          </label>
          <ThemeControls value={theme} onChange={onTheme} />
        </div>
      )}
    </div>
  );
}
