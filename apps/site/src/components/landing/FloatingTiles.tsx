// Floating hero tiles: small, real, in-page components around the headline.
// Interaction mechanism adapted from Libraries.dev's hero tiles (sites/home/src/hero-tiles.tsx),
// MIT © 2026 Jakub Antalik: magnetic lean toward the pointer (12% of the offset, capped at 6px) on
// the `translate` property, a drag offset in CSS vars on `transform`, and a bounce lift on hover,
// so all three compose. Entrance drift plays once; nothing loops. Fine pointers only, and none of
// it under reduced motion.
import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { Icon } from "../islands/Icon";

const MAGNET_PULL = 0.12;
const MAGNET_MAX = 6;
const DRAG_SLOP = 4;
const motionOK = () => typeof window !== "undefined" && matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches;

interface TileSpec {
  id: string;
  label: string;
  href: string;
  /** Position on desktop, as % of the hero box (centre of the tile). */
  x: number;
  y: number;
  size: number;
  delay: number;
  Demo: (p: { active: boolean }) => React.ReactElement;
}

export default function FloatingTiles({ counts }: { counts: Record<string, number> }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const tiles: TileSpec[] = [
    { id: "switch", label: "Switch", href: "/components/switch", x: 13, y: 22, size: 156, delay: 0.05, Demo: SwitchDemo },
    { id: "date", label: "Date picker", href: "/compare/date-picker", x: 86, y: 19, size: 168, delay: 0.12, Demo: DateDemo },
    { id: "loader", label: "Loader", href: "/components/loader", x: 7, y: 60, size: 140, delay: 0.2, Demo: LoaderDemo },
    { id: "button", label: "Button", href: "/compare/button", x: 92, y: 58, size: 148, delay: 0.28, Demo: ButtonDemo },
    { id: "slider", label: "Slider", href: "/components/slider", x: 15, y: 80, size: 148, delay: 0.36, Demo: SliderDemo },
    { id: "rating", label: "Rating", href: "/components/rating", x: 84, y: 80, size: 140, delay: 0.44, Demo: RatingDemo },
  ];
  return (
    <>
      <div ref={boxRef} className="pointer-events-none absolute inset-0 hidden md:block" aria-label="Live component samples" role="group">
        {tiles.map((t) => (
          <Tile key={t.id} tile={t} bounds={() => boxRef.current?.getBoundingClientRect() ?? null} count={counts[t.href.split("/").pop()!]} />
        ))}
      </div>
      {/* Phones: three of the live tiles in a row under the actions, so the idea survives at 390px. */}
      <div className="relative z-10 order-last mt-10 flex justify-center gap-3 md:hidden" aria-label="Live component samples" role="group">
        {tiles.filter((t) => ["switch", "date", "loader"].includes(t.id)).map((t) => (
          <Tile key={t.id} tile={{ ...t, size: 104 }} inline bounds={() => null} count={counts[t.href.split("/").pop()!]} />
        ))}
      </div>
    </>
  );
}

function Tile({ tile, bounds, count, inline = false }: { tile: TileSpec; bounds: () => DOMRect | null; count?: number; inline?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ id: number; dx: number; dy: number; moved: boolean } | null>(null);
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setEntered(true), 30);
    return () => clearTimeout(t);
  }, []);

  const setMagnet = (x: number, y: number) => {
    ref.current?.style.setProperty("--mx", `${x}px`);
    ref.current?.style.setProperty("--my", `${y}px`);
  };
  const clamp = useCallback(
    (x: number, y: number) => {
      const box = bounds();
      const el = ref.current;
      if (!box || !el) return { x, y };
      const r = el.getBoundingClientRect();
      const restLeft = r.left - pos.x;
      const restTop = r.top - pos.y;
      return { x: Math.max(box.left - restLeft, Math.min(box.right - r.width - restLeft, x)), y: Math.max(box.top - restTop, Math.min(box.bottom - r.height - restTop, y)) };
    },
    [bounds, pos.x, pos.y],
  );

  // Drag starts only from the tile chrome (the frame), never from the live control inside.
  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-demo], a")) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    drag.current = { id: e.pointerId, dx: e.clientX - pos.x, dy: e.clientY - pos.y, moved: false };
    setDragging(true);
    setMagnet(0, 0);
  };
  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) {
      if (!motionOK()) return;
      const el = e.currentTarget;
      const r = el.getBoundingClientRect();
      const mx = parseFloat(el.style.getPropertyValue("--mx")) || 0;
      const my = parseFloat(el.style.getPropertyValue("--my")) || 0;
      const lean = (v: number) => Math.max(-MAGNET_MAX, Math.min(MAGNET_MAX, v * MAGNET_PULL));
      setMagnet(lean(e.clientX - (r.left - mx) - r.width / 2), lean(e.clientY - (r.top - my) - r.height / 2));
      return;
    }
    if (e.pointerId !== d.id) return;
    const next = clamp(e.clientX - d.dx, e.clientY - d.dy);
    if (!d.moved && Math.hypot(next.x - pos.x, next.y - pos.y) > DRAG_SLOP) d.moved = true;
    setPos(next);
  };
  const endDrag = (e: RPointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
  };

  const { Demo } = tile;
  return (
    <div
      ref={ref}
      data-tile={tile.id}
      data-state={active ? "active" : "idle"}
      onPointerEnter={() => setActive(true)}
      onPointerLeave={() => {
        setActive(false);
        setMagnet(0, 0);
      }}
      onFocus={() => setActive(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setActive(false)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      className={inline ? "hero-tile hero-tile-inline pointer-events-auto relative select-none" : "hero-tile pointer-events-auto absolute touch-none select-none"}
      data-dragging={dragging || undefined}
      style={
        {
          ...(inline ? {} : { left: `${tile.x}%`, top: `${tile.y}%`, marginLeft: -tile.size / 2, marginTop: -tile.size / 2 }),
          width: tile.size,
          height: tile.size,
          "--drag-x": `${pos.x}px`,
          "--drag-y": `${pos.y}px`,
          "--enter-delay": `${tile.delay}s`,
          zIndex: dragging ? 7 : 5,
        } as React.CSSProperties
      }
      data-entered={entered || undefined}
    >
      <div className="hero-tile-stage">
        <div data-demo className={inline ? "flex size-full scale-[0.82] items-center justify-center" : "flex size-full scale-[1.3] items-center justify-center"}>
          <Demo active={active} />
        </div>
      </div>
      <a href={tile.href} className="hero-tile-pill" tabIndex={0}>
        {tile.label}
        {count ? <span className="font-mono text-[11px] text-fg-subtle">{count}</span> : null}
        <Icon name="arrowRight" size={12} />
      </a>
    </div>
  );
}

/* ---------- The tiny demos. Each is a real, working control, styled in our tokens. ---------- */

function SwitchDemo() {
  const [on, setOn] = useState(true);
  return (
    <button type="button" role="switch" aria-checked={on} aria-label="Sample switch" onClick={() => setOn(!on)} className={`relative h-7 w-12 rounded-full transition-colors duration-300 ${on ? "bg-dusk-amber" : "bg-surface-3"}`}>
      <span className={`absolute top-1 left-1 size-5 rounded-full bg-fg shadow transition-transform duration-300 ease-[var(--ease-bounce)] ${on ? "translate-x-5" : ""}`} />
    </button>
  );
}

function DateDemo({ active }: { active: boolean }) {
  const [day, setDay] = useState(12);
  const step = (d: number) => setDay((x) => Math.min(31, Math.max(1, x + d)));
  return (
    <div className="flex flex-col items-center gap-1.5">
      <p className="font-mono text-[9px] tracking-wide text-fg-subtle">DEC 2026</p>
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Previous day" onClick={() => step(-1)} className="flex size-6 items-center justify-center rounded-[7px] text-fg-muted hover:bg-surface-3 hover:text-fg">
          <Icon name="chevronRight" size={13} className="rotate-180" />
        </button>
        <span className={`flex size-8 items-center justify-center rounded-[9px] text-[13px] font-semibold tabular-nums transition-colors ${active ? "bg-fg text-fg-inverse" : "bg-surface-3 text-fg"}`} aria-live="polite">{day}</span>
        <button type="button" aria-label="Next day" onClick={() => step(1)} className="flex size-6 items-center justify-center rounded-[7px] text-fg-muted hover:bg-surface-3 hover:text-fg">
          <Icon name="chevronRight" size={13} />
        </button>
      </div>
    </div>
  );
}

function LoaderDemo({ active }: { active: boolean }) {
  // Spins only while hovered or focused: event-driven, never a loop at rest.
  return (
    <span role="img" aria-label="Sample loader" className="relative block size-9">
      <svg viewBox="0 0 36 36" className={`size-9 ${active ? "animate-spin" : ""}`} style={{ animationDuration: "0.9s" }}>
        <circle cx="18" cy="18" r="14" fill="none" stroke="var(--line-strong)" strokeWidth="3" />
        <circle cx="18" cy="18" r="14" fill="none" stroke="var(--dusk-amber)" strokeWidth="3" strokeLinecap="round" strokeDasharray="22 66" />
      </svg>
    </span>
  );
}

function ButtonDemo({ active }: { active: boolean }) {
  const [n, setN] = useState(0);
  return (
    <button type="button" onClick={() => setN(n + 1)} className={`relative h-8 overflow-hidden rounded-[10px] px-3 text-[12px] font-medium text-fg-inverse transition-all duration-300 ${active ? "bg-fg shadow-[0_6px_24px_-6px_var(--dusk-amber)]" : "bg-fg/85"}`}>
      {n ? `Clicked ${n}` : "Click me"}
    </button>
  );
}

function SliderDemo() {
  const [v, setV] = useState(62);
  return (
    <label className="flex w-[96px] flex-col gap-2">
      <span className="flex justify-between font-mono text-[9px] text-fg-subtle"><span>VOL</span><span className="tabular-nums">{v}</span></span>
      <input type="range" min={0} max={100} value={v} onChange={(e) => setV(Number(e.target.value))} aria-label="Sample slider" className="hero-range w-full" />
    </label>
  );
}

function RatingDemo({ active }: { active: boolean }) {
  const [r, setR] = useState(3);
  const [hover, setHover] = useState(0);
  return (
    <div className="flex" role="radiogroup" aria-label="Sample rating" onPointerLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" role="radio" aria-checked={r === i} aria-label={`${i} stars`} onPointerEnter={() => setHover(i)} onClick={() => setR(i)} className={`flex size-[19px] items-center justify-center transition-transform duration-200 ${active && (hover || r) >= i ? "scale-110" : ""}`}>
          <Icon name="star" size={14} filled={(hover || r) >= i} className={(hover || r) >= i ? "text-star" : "text-fg-subtle"} />
        </button>
      ))}
    </div>
  );
}
