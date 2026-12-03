// Pick a component: types grouped the way people look for them. Hovering, focusing or tapping one
// shows four real previews of it from different libraries; one highlight pill springs between the
// chips. Every preview tile opens its component page and "Compare" opens the full comparison.
import { button, chip, cn, Icon } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { animate } from "motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { onceInView, reduceMotion, useReveal } from "../../lib/reveal.ts";
import { ComponentLink, isPreviewUrl, SplitText } from "./primitives.tsx";
import type { ExplorerGroup, ExplorerType } from "./types.ts";

export interface TypeExplorerProps {
  groups: ExplorerGroup[];
  /** All comparisons, for the "All N comparisons" link. */
  total: number;
  /** A type the board above already shows; the explorer opens on the next one. */
  skipType?: string;
}

export function TypeExplorer({
  groups: rawGroups,
  total,
  skipType = "date-picker",
}: TypeExplorerProps) {
  const groups = rawGroups
    .map((g) => ({
      ...g,
      items: g.items.map((t) => ({
        ...t,
        picks: t.picks.filter((p) => isPreviewUrl(p.cardLight)),
      })),
    }))
    .filter((g) => g.items.length > 0);
  const all = groups.flatMap((g) => g.items);
  const initial = (all.find((t) => t.type !== skipType) ?? all[0])?.type ?? "";

  const ref = useReveal<HTMLElement>();
  const columnRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const chipRefs = useRef(new Map<string, HTMLElement>());
  const readyRef = useRef(false);
  const [active, setActive] = useState(initial);
  const [pillReady, setPillReady] = useState(false);
  const current: ExplorerType | undefined = all.find((t) => t.type === active) ?? all[0];

  // Measured relative to the column; springs unless told to land instantly.
  const place = useCallback((type: string, instant = false) => {
    const column = columnRef.current;
    const pill = pillRef.current;
    const el = chipRefs.current.get(type);
    if (!readyRef.current || !column || !pill || !el) return;
    const c = column.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    animate(
      pill,
      { x: r.left - c.left, y: r.top - c.top, width: r.width, height: r.height },
      instant || reduceMotion()
        ? { duration: 0 }
        : { type: "spring", duration: 0.45, bounce: 0.15 },
    );
  }, []);

  // The pill arrives after the chips have cascaded in.
  const activeRef = useRef(active);
  activeRef.current = active;
  useEffect(() => {
    const column = columnRef.current;
    if (!column) return;
    let timer = 0;
    const stop = onceInView(
      column,
      () => {
        timer = window.setTimeout(
          () => {
            readyRef.current = true;
            place(activeRef.current, true);
            setPillReady(true);
            if (pillRef.current) pillRef.current.style.opacity = "1";
          },
          reduceMotion() ? 0 : 650,
        );
      },
      0.1,
    );
    const ro = new ResizeObserver(() => place(activeRef.current, true));
    ro.observe(column);
    return () => {
      stop();
      clearTimeout(timer);
      ro.disconnect();
    };
  }, [place]);

  const show = (type: string) => {
    if (type === activeRef.current) return;
    setActive(type);
    place(type);
  };

  if (!current) return null;

  return (
    <section
      ref={ref}
      className="landing-defer frame py-16 [--cis:52rem] md:py-24"
      aria-labelledby="explore-title"
    >
      <div className="mb-12 flex flex-wrap items-end justify-between gap-6">
        <SplitText id="explore-title" className="section-title" lines={["Pick a component."]} />
        <Link to="/compare" className={button("ghost", "md", "max-sm:-ml-4.5 sm:-mr-4.5")}>
          {total > 0 ? `All ${total.toLocaleString("en")} comparisons` : "All comparisons"}
          <Icon name="arrowRight" size={15} />
        </Link>
      </div>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)] lg:gap-16">
        <div
          ref={columnRef}
          className="explorer-chips relative"
          data-pill-ready={pillReady ? "" : undefined}
        >
          <span ref={pillRef} className="explorer-pill" aria-hidden="true" />
          <div className="space-y-8" data-stagger="">
            {groups.map((group) => (
              <div key={group.id}>
                <h3 className="meta-label mb-3.5">{group.label}</h3>
                <div className="flex flex-wrap gap-2">
                  {group.items.map((t) => {
                    const on = t.type === current.type;
                    return (
                      <button
                        key={t.type}
                        type="button"
                        ref={(el) => {
                          if (el) chipRefs.current.set(t.type, el);
                          else chipRefs.current.delete(t.type);
                        }}
                        aria-pressed={on}
                        aria-controls="explorer-stage"
                        data-active={on ? "true" : undefined}
                        className={chip(false, "explorer-chip relative z-10")}
                        onPointerEnter={(e) => {
                          if (e.pointerType === "mouse") show(t.type);
                        }}
                        onFocus={() => show(t.type)}
                        onClick={() => show(t.type)}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="min-w-0" data-reveal="lead">
          <div
            id="explorer-stage"
            className="relative aspect-[16/10.3] overflow-hidden rounded-stage bg-surface"
          >
            {all.map((t) => {
              const on = t.type === current.type;
              const picks = t.picks.slice(0, 4);
              return (
                <div
                  key={t.type}
                  className="explorer-layer absolute inset-0 grid grid-cols-2 grid-rows-2 gap-3 p-3"
                  data-active={on ? "true" : undefined}
                  aria-hidden={on ? undefined : true}
                >
                  {Array.from({ length: 4 }, (_, j) => {
                    const p = picks[j];
                    if (!p) {
                      return (
                        <Link
                          key={j}
                          to="/compare/$type"
                          params={{ type: t.type }}
                          tabIndex={on ? undefined : -1}
                          className="explorer-tile flex items-center justify-center rounded-tile bg-surface-2 text-meta text-fg-subtle transition-colors hover:text-fg"
                          style={{ "--j": j } as React.CSSProperties}
                        >
                          {j === 0 ? `See ${t.label.toLowerCase()}` : ""}
                        </Link>
                      );
                    }
                    return (
                      <ComponentLink
                        key={p.id}
                        id={p.id}
                        tabIndex={on ? undefined : -1}
                        aria-label={`${p.title} from ${p.library}`}
                        className="explorer-tile relative block overflow-hidden rounded-tile"
                        style={
                          {
                            "--j": j,
                            backgroundColor: p.toneLight || "var(--stage)",
                          } as React.CSSProperties
                        }
                      >
                        <img
                          src={p.cardLight}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          width={640}
                          height={400}
                          className="size-full object-cover"
                        />
                        <span className="absolute bottom-2.5 left-2.5 rounded-full bg-bg/90 px-2.5 py-1 text-2xs font-medium text-fg">
                          {p.library}
                        </span>
                      </ComponentLink>
                    );
                  })}
                </div>
              );
            })}
          </div>
          <div className="mt-5 flex items-center justify-between gap-4 px-1">
            <div className="min-w-0" aria-live="polite">
              <p className="truncate text-xl font-semibold tracking-[-0.025em]">{current.label}</p>
              <p className="mt-1 text-meta text-fg-subtle">
                {/* One entry per library, so the two counts are the same number: say it once. */}
                {(current.libraries || current.count).toLocaleString("en")}{" "}
                {(current.libraries || current.count) === 1 ? "library" : "libraries"}, live
              </p>
            </div>
            <Link
              to="/compare/$type"
              params={{ type: current.type }}
              className={cn(button("primary", "md"))}
            >
              Compare
              <Icon name="arrowRight" size={15} />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
