// One tell drawn twice: the AI default and the fix, side by side from 768px up, one at a time
// with a flip button below that.
//
// The fixed side is ordinary page markup, so the page's own audit (check_design) measures it with
// the rest of /design/tells: it has to pass. The AI default is static HTML in a shadow root
// (declarative on the server, attached on the client): the audit walks the document's own tree,
// so the tells drawn on purpose are never scored as the page's design. Inherited CSS variables
// cross the shadow boundary, so both sides follow the theme.
import { cn, Icon } from "@cc/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { SlopMarkup } from "./examples/types.ts";

/** Shared by every AI-default fragment: the same plain card the fix uses, before the tell. */
const SLOP_BASE = `
:host { display: block; color: var(--fg); }
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
.card { background: var(--surface); border-radius: 16px; box-shadow: var(--shadow-tile); padding: 20px; display: flex; flex-direction: column; gap: 14px; font-size: 14px; line-height: 1.45; }
.row { display: flex; align-items: center; gap: 12px; }
.between { justify-content: space-between; }
.muted { color: var(--fg-muted); }
.small { font-size: 13px; }
.title { font-size: 15px; font-weight: 600; }
.num { font-variant-numeric: tabular-nums; }
.btn { display: inline-flex; align-items: center; height: 32px; padding: 0 14px; border-radius: 999px; background: var(--primary); color: var(--primary-fg); font-size: 13px; font-weight: 500; white-space: nowrap; }
.list > * + * { border-top: 1px solid var(--line); }
.list > * { padding: 9px 0; }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
`;

/** Static HTML in its own shadow root. `replay` re-inserts it, which restarts CSS animations. */
function SlopRoot({ slop, replay }: { slop: SlopMarkup; replay: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const markup = `<style>${SLOP_BASE}${slop.css ?? ""}</style>${slop.html}`;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = el.shadowRoot ?? el.attachShadow({ mode: "open" });
    root.innerHTML = markup;
  }, [markup, replay]);
  return (
    <div
      ref={ref}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: `<template shadowrootmode="open">${markup}</template>` }}
    />
  );
}

type Side = "slop" | "fixed";

export function SpecimenPair({
  name,
  slop,
  fixed,
  replayable,
}: {
  name: string;
  slop: SlopMarkup;
  fixed: ReactNode;
  /** The AI default animates: offer a replay, since it plays once. */
  replayable?: boolean;
}) {
  const [side, setSide] = useState<Side>("slop");
  const [replay, setReplay] = useState(0);
  const flipTo = useRef<Record<Side, HTMLButtonElement | null>>({ slop: null, fixed: null });
  const flipped = useRef(false);
  const flip = (to: Side) => {
    flipped.current = true;
    setSide(to);
  };
  // The pressed button hides with its side; once the other side shows, focus its flip-back button.
  useEffect(() => {
    if (!flipped.current) return;
    flipped.current = false;
    flipTo.current[side]?.focus();
  }, [side]);

  const figure = (s: Side, body: ReactNode) => {
    const shown = side === s;
    const other: Side = s === "slop" ? "fixed" : "slop";
    return (
      <figure
        data-specimen={s === "slop" ? "ai-default" : "fixed"}
        aria-label={`${name}: ${s === "slop" ? "AI default" : "fixed"}`}
        className={cn(
          "flex min-w-0 flex-col gap-3 max-md:col-start-1 max-md:row-start-1 max-md:duration-150 max-md:ease-out",
          // Showing switches visibility at once (so focus can land); hiding fades it out first.
          shown
            ? "max-md:transition-opacity"
            : "max-md:invisible max-md:opacity-0 max-md:transition-[opacity,visibility]",
        )}
      >
        <figcaption className="flex h-8 items-center gap-2 text-meta font-medium">
          {s === "slop" ? (
            <>
              <Icon name="x" size={14} className="text-fg-subtle" />
              <span className="text-fg-muted">AI default</span>
            </>
          ) : (
            <>
              <Icon name="check" size={14} className="text-ok" />
              <span className="text-fg">Fixed</span>
            </>
          )}
          {s === "slop" && replayable && (
            <button
              type="button"
              onClick={() => setReplay((n) => n + 1)}
              data-tip="Play the AI default's entrance again"
              className="ml-2 inline-flex h-8 items-center gap-2 rounded-full px-3 text-meta text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
            >
              <Icon name="reload" size={14} />
              Replay
            </button>
          )}
          <button
            ref={(b) => {
              flipTo.current[s] = b;
            }}
            type="button"
            onClick={() => flip(other)}
            tabIndex={shown ? undefined : -1}
            className="ml-auto inline-flex h-8 items-center gap-2 rounded-full bg-surface-2 px-3 text-meta text-fg transition-colors hover:bg-surface-3 md:hidden"
          >
            {s === "slop" ? "Show fix" : "Show AI default"}
          </button>
        </figcaption>
        <div className="flex flex-1 flex-col justify-center rounded-tile bg-stage p-4 sm:p-6">
          {body}
        </div>
      </figure>
    );
  };

  return (
    <div className="grid gap-x-4 gap-y-6 md:grid-cols-2">
      {figure("slop", <SlopRoot slop={slop} replay={replay} />)}
      {figure("fixed", fixed)}
    </div>
  );
}
