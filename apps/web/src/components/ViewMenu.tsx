// One "View" panel for the compare page's occasional settings (shortlist only, try in my theme), so
// the toolbar keeps only what people use on every visit (Open all, Phone, Dark, source chips).
import { button, cn, Icon } from "@cc/ui";
import { useEffect, useRef, useState } from "react";
import { type PreviewTheme, switchTrack, ThemeControls } from "./ThemePopover.tsx";

interface ViewMenuProps {
  only: boolean;
  onOnly: (value: boolean) => void;
  picks: number;
  theme: PreviewTheme | null;
  onTheme: (theme: PreviewTheme | null) => void;
}

export function ViewMenu({ only, onOnly, picks, theme, onTheme }: ViewMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // Focus moves into the panel on open and back to the trigger when it closes with Escape.
  useEffect(() => {
    if (open)
      ref.current?.querySelector<HTMLElement>('[role="dialog"] input:not(:disabled)')?.focus();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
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
      <button
        ref={triggerRef}
        type="button"
        className={button("secondary", "md", "tip-end max-sm:w-10 max-sm:px-0")}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={active ? `View, ${active} on` : "View"}
        onClick={() => setOpen(!open)}
        data-tip={open ? undefined : "Shortlist only, your theme"}
      >
        <Icon name="filter" size={15} />
        <span className="max-sm:sr-only">View</span>
        {active > 0 && (
          <span className="flex size-5 items-center justify-center rounded-full bg-accent font-mono text-2xs text-accent-fg tabular-nums max-sm:absolute max-sm:-top-1 max-sm:-right-1">
            {active}
          </span>
        )}
        <Icon
          name="chevronDown"
          size={14}
          className={cn(
            "text-fg-subtle transition-transform duration-200 max-sm:hidden",
            open && "rotate-180",
          )}
        />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="View settings"
          className="absolute top-12 right-0 z-40 w-80 max-w-[calc(100vw-2*var(--frame-x))] space-y-5 rounded-tile bg-bg-raised p-5 shadow-pop animate-[pop-in_0.18s_var(--ease-out)]"
        >
          <label
            className={cn(
              "flex items-center justify-between gap-3 text-sm font-medium",
              picks || only ? "cursor-pointer text-fg" : "text-fg-subtle",
            )}
          >
            <span className="flex items-center gap-2">
              Shortlist only
              <span className="font-mono text-2xs text-fg-subtle tabular-nums">{picks}</span>
            </span>
            <input
              type="checkbox"
              className="peer sr-only"
              checked={only}
              disabled={!picks && !only}
              onChange={(e) => onOnly(e.target.checked)}
            />
            <span aria-hidden="true" className={switchTrack} />
          </label>
          <ThemeControls value={theme} onChange={onTheme} />
        </div>
      )}
    </div>
  );
}
