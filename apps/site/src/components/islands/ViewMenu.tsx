// One "View" panel for the compare page's occasional settings (shortlist only, try in my theme), so
// the toolbar keeps only what people use on every visit (Open all, Phone, Dark, source chips).
import { useEffect, useRef, useState } from "react";
import { button } from "@/lib/styles";
import { Icon } from "./Icon";
import { ThemeControls, type PreviewTheme } from "./ThemePopover";

interface Props {
  only: boolean;
  onOnly: (v: boolean) => void;
  picks: number;
  theme: PreviewTheme | null;
  onTheme: (t: PreviewTheme | null) => void;
}

export default function ViewMenu({ only, onOnly, picks, theme, onTheme }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // Focus moves into the panel on open and back to the trigger when it closes with Escape.
  useEffect(() => {
    if (open) ref.current?.querySelector<HTMLElement>('[role="dialog"] input:not(:disabled)')?.focus();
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
  const active = (only ? 1 : 0) + (theme ? 1 : 0);
  return (
    <div ref={ref} className="relative">
      <button ref={triggerRef} type="button" className={button("secondary", "md", "tip-end max-sm:w-10 max-sm:px-0")} aria-expanded={open} aria-haspopup="dialog" aria-label={only || theme ? `View, ${active} on` : "View"} onClick={() => setOpen(!open)} data-tip={open ? undefined : "Shortlist only, your theme"}>
        <Icon name="filter" size={15} />
        <span className="max-sm:sr-only">View</span>
        {active > 0 && <span className="flex size-5 max-sm:absolute max-sm:-top-1 max-sm:-right-1 items-center justify-center rounded-full bg-accent font-mono text-2xs text-accent-fg tabular-nums">{active}</span>}
        <Icon name="chevronDown" size={14} className={`text-fg-subtle transition-transform duration-200 max-sm:hidden ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div role="dialog" aria-label="View settings" className="absolute top-12 right-0 z-40 w-80 max-w-[calc(100vw-2*var(--frame-x))] space-y-5 rounded-tile bg-bg-raised p-5 shadow-pop animate-[pop-in_0.18s_var(--ease-out)]">
          <label className={`flex items-center justify-between gap-3 text-sm font-medium ${picks || only ? "cursor-pointer text-fg" : "text-fg-subtle"}`}>
            <span className="flex items-center gap-2">
              Shortlist only
              <span className="font-mono text-2xs text-fg-subtle tabular-nums">{picks}</span>
            </span>
            <input type="checkbox" className="peer sr-only" checked={only} disabled={!picks && !only} onChange={(e) => onOnly(e.target.checked)} aria-label="Shortlist only" />
            <span className="relative h-5 w-9 shrink-0 rounded-full bg-surface-3 transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-accent after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-fg after:transition-transform peer-checked:after:translate-x-4 peer-checked:after:bg-accent-fg" />
          </label>
          <ThemeControls value={theme} onChange={onTheme} />
        </div>
      )}
    </div>
  );
}
