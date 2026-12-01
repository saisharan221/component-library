// The compare grid (Part 04): the same component from many libraries, side by side.
// Behaviour ported from the approved prototype (apps/previews/site/compare/date-picker):
// Desktop/Phone scaled to fit with a width + zoom badge, Open all / Close all over postMessage,
// dark mode reloads previews with ?mode=dark, a shared animated row height from reported heights,
// and a shortlist whose state lives in the URL (?view=&mode=&pick=&only=).
// At this scale tiles start as thumbnails and only a few go live at once (see live-frames.ts).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FRAME_HEIGHT, MIN_STAGE, THUMB_CAPTURE_WIDTH, VIEW_WIDTH, factsLine, type CompareEntry } from "@/lib/compare-types";
import { acquire, releaseSlot, unpinAll } from "@/lib/live-frames";
import { copyText, shortlist, toast } from "@/lib/store";
import { button, chip, chipCount, iconButton, toggle } from "@/lib/styles";
import { bundleSource } from "@/lib/credit";
import { cx } from "@/lib/cx";
import { Icon } from "./Icon";
import { encodeTheme, type PreviewTheme } from "./ThemePopover";
import ViewMenu from "./ViewMenu";

type View = "desktop" | "phone";
type Mode = "dark" | "light";
type Filter = "all" | "registry" | "npm" | "html";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "registry", label: "shadcn registry" },
  { value: "npm", label: "npm package" },
  { value: "html", label: "HTML/CSS" },
];

interface Props {
  entries: CompareEntry[];
  typeLabel: string;
  previewOrigin: string;
  /** "stage": the landing page's compact mini-compare (no URL state, filters or shortlist bar). */
  variant?: "page" | "stage";
  fullHref?: string;
  /** Stage variant: heading shown in the same row as the controls. */
  stageTitle?: string;
  /** Stage variant: how many libraries the full comparison has, shown beside the heading. */
  stageCount?: number;
}

function readUrl() {
  if (typeof window === "undefined") return { view: "desktop" as View, mode: "light" as Mode, pick: [] as string[], only: false, filter: "all" as Filter };
  const p = new URLSearchParams(location.search);
  return {
    view: (p.get("view") === "phone" ? "phone" : "desktop") as View,
    // Previews default to each library's light mode: on the dark chrome the components bring the
    // colour (as in the approved prototype). A shared link can ask for dark.
    mode: (p.get("mode") === "dark" ? "dark" : "light") as Mode,
    pick: (p.get("pick") ?? "").split(",").filter(Boolean),
    only: p.get("only") === "1",
    filter: (["registry", "npm", "html"].includes(p.get("filter") ?? "") ? p.get("filter") : "all") as Filter,
  };
}

const reducedMotion = () => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;


export default function CompareGrid({ entries, typeLabel, previewOrigin, variant = "page", fullHref, stageTitle, stageCount }: Props) {
  const stage = variant === "stage";
  const initial = useMemo(() => (stage ? { view: "desktop" as View, mode: "light" as Mode, pick: [] as string[], only: false, filter: "all" as Filter } : readUrl()), []);
  const [view, setView] = useState<View>(initial.view);
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [only, setOnly] = useState(initial.only);
  const [filter, setFilter] = useState<Filter>(initial.filter);
  const [theme, setTheme] = useState<PreviewTheme | null>(null);
  const [heights, setHeights] = useState<Record<string, number>>({});
  const [openAll, setOpenAll] = useState<number>(0); // bump to request "open" in live tiles
  const [hydrated, setHydrated] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const saved = shortlist.use();

  // Picks from a shared link join the visitor's shortlist, so the link round-trips.
  useEffect(() => {
    const missing = initial.pick.filter((id) => !shortlist.has(id) && entries.some((e) => e.id === id));
    if (missing.length) shortlist.replace([...shortlist.get(), ...missing]);
    setHydrated(true);
  }, []);

  const picks = useMemo(() => new Set(entries.filter((e) => saved.includes(e.id)).map((e) => e.id)), [saved, entries]);
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: entries.length, registry: 0, npm: 0, html: 0 };
    for (const e of entries) if (e.adapter in c) c[e.adapter as Filter]++;
    return c;
  }, [entries]);
  const visible = entries.filter((e) => (filter === "all" || e.adapter === filter) && (!only || picks.has(e.id)));

  // URL state, so any view can be shared.
  useEffect(() => {
    if (!hydrated || stage) return;
    const next = new URLSearchParams();
    if (view !== "desktop") next.set("view", view);
    if (mode !== "light") next.set("mode", mode);
    if (filter !== "all") next.set("filter", filter);
    if (picks.size) next.set("pick", [...picks].join(","));
    if (only) next.set("only", "1");
    history.replaceState(null, "", `${location.pathname}${next.size ? `?${next}` : ""}${location.hash}`);
  }, [view, mode, filter, picks, only, hydrated]);

  // Heights reported by live previews (cmp:height); thumbnails fall back to the gate's measurement.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== previewOrigin || event.data?.type !== "cmp:height") return;
      const frame = [...(gridRef.current?.querySelectorAll("iframe") ?? [])].find((f) => f.contentWindow === event.source);
      const id = frame?.closest<HTMLElement>("[data-entry]")?.dataset.entry;
      if (id) setHeights((h) => (h[`${id}:${view}`] === event.data.height ? h : { ...h, [`${id}:${view}`]: event.data.height }));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [previewOrigin, view]);

  // Tiles in the same row share a stage height (so fact rows align) without one tall preview
  // leaving every other tile mostly empty. Column count is measured from the rendered grid.
  const [cols, setCols] = useState(1);
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const measure = () => setCols(Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length));
    const ro = new ResizeObserver(measure);
    ro.observe(grid);
    measure();
    return () => ro.disconnect();
  }, [view]);
  const ownHeight = (e: CompareEntry) => Math.min(FRAME_HEIGHT, Math.max(48, heights[`${e.id}:${view}`] ?? e.height[view] ?? MIN_STAGE));
  const rowHeight = (i: number) => {
    const start = i - (i % cols);
    return Math.max(MIN_STAGE, ...visible.slice(start, start + cols).map((x) => ownHeight(x) + 32));
  };

  const post = useCallback((type: "cmp:open" | "cmp:close") => {
    // Opening a picker focuses inside its iframe, which scrolls the page; keep the reader in place.
    const y = window.scrollY;
    const hold = () => window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior });
    window.addEventListener("scroll", hold);
    setTimeout(() => window.removeEventListener("scroll", hold), 500);
    for (const frame of gridRef.current?.querySelectorAll<HTMLIFrameElement>("iframe[src]") ?? []) frame.contentWindow?.postMessage({ type }, previewOrigin);
  }, [previewOrigin]);

  const [opened, setOpened] = useState(false);
  const doOpenAll = () => {
    setOpened(true);
    // Bring the grid into view first, so there are visible tiles to open.
    const grid = gridRef.current;
    const top = grid?.getBoundingClientRect().top ?? 0;
    if (grid && top > window.innerHeight * 0.55) {
      window.scrollBy({ top: top - 140, behavior: reducedMotion() ? "auto" : "smooth" });
      setTimeout(() => setOpenAll((n) => n + 1), reducedMotion() ? 50 : 450);
    } else setOpenAll((n) => n + 1); // visible tiles go live (within the budget), then open once ready
  };
  const doCloseAll = () => {
    post("cmp:close");
    unpinAll();
    setOpened(false);
  };
  const openToggle = (
    <button
      type="button"
      className={opened ? button("secondary", "md") : button(stage ? "primary" : "accent", "md")}
      aria-pressed={opened}
      onClick={opened ? doCloseAll : doOpenAll}
      data-open-all
      aria-label={opened ? "Close all" : "Open all"}
      data-tip={opened ? "Close every open preview (Esc)" : "Open every visible preview at once"}
    >
      <Icon name={opened ? "collapse" : "expand"} size={15} />
      {opened ? "Close all" : "Open all"}
    </button>
  );
  const phoneToggle = (
    <button type="button" className={toggle(view === "phone", "md", "max-sm:w-10 max-sm:px-0")} aria-pressed={view === "phone"} aria-label="Phone" onClick={() => setView(view === "phone" ? "desktop" : "phone")} data-tip={view === "phone" ? "Back to desktop width (768px)" : "Preview at phone width (390px)"}>
      <Icon name="phone" size={15} />
      <span className="max-sm:sr-only">Phone</span>
    </button>
  );

  const copyLink = () => {
    const url = new URL(location.href);
    copyText(url.toString(), picks.size ? `Link copied with ${picks.size} picks` : "Link copied");
  };

  const themeParam = theme ? encodeTheme(theme) : null;

  return (
    <div
      className="cmp"
      onKeyDown={(e) => {
        if (e.key === "Escape") doCloseAll();
      }}
    >
      {stage && (
        <div className="mb-6 flex flex-wrap items-center gap-3">
          {stageTitle && (
            <h2 id="stage-title" className="mr-auto flex w-full items-baseline gap-3 pl-1 text-xl font-semibold tracking-[-0.03em] text-fg sm:w-auto">
              {stageTitle}
              {stageCount ? <span className="text-ui font-medium tracking-normal text-fg-subtle tabular-nums">{stageCount} libraries</span> : null}
            </h2>
          )}
          {phoneToggle}
          {openToggle}
          {fullHref && (
            <a href={fullHref} className={button("ghost", "md", cx("max-sm:hidden", !stageTitle && "ml-auto"))}>
              Full comparison
              <Icon name="arrowRight" size={15} />
            </a>
          )}
        </div>
      )}
      {/* Controls: one flat row, sticky under the header. Phones: chips scroll on their own row. */}
      {!stage && (
        <div className="cmp-bar tips-below sticky top-[var(--header-h)] z-30 -mx-[var(--frame-x)] mb-8 bg-bg/85 px-[var(--frame-x)] py-3 backdrop-blur-xl">
          <div className="flex flex-wrap items-center gap-3">
            {openToggle}
            {phoneToggle}
            <button type="button" className={toggle(mode === "dark", "md", "max-sm:w-10 max-sm:px-0")} aria-pressed={mode === "dark"} aria-label="Dark" onClick={() => setMode(mode === "dark" ? "light" : "dark")} data-tip={mode === "dark" ? "Back to each library's light mode" : "Show every preview in dark mode"}>
              <Icon name="moon" size={15} />
              <span className="max-sm:sr-only">Dark</span>
            </button>
            <div className="flex items-center gap-2 max-lg:order-last max-lg:-mx-[var(--frame-x)] max-lg:w-[calc(100%+var(--frame-x)*2)] max-lg:overflow-x-auto max-lg:px-[var(--frame-x)] max-lg:[scrollbar-width:none] lg:ml-4" role="group" aria-label="Filter by source">
              {FILTERS.filter((f) => f.value === "all" || counts[f.value]).map((f) => (
                <button key={f.value} type="button" aria-pressed={filter === f.value} className={chip(filter === f.value)} onClick={() => setFilter(f.value)}>
                  {f.label}
                  <span className={chipCount(filter === f.value)}>{counts[f.value]}</span>
                </button>
              ))}
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-3">
              {theme && <span className="inline-flex h-9 items-center rounded-full bg-accent-soft px-4 text-meta font-medium whitespace-nowrap text-accent-ink max-xl:hidden">Your theme</span>}
              <ViewMenu only={only} onOnly={setOnly} picks={picks.size} theme={theme} onTheme={setTheme} />
              <button type="button" className={button("secondary", "md", "tip-end max-sm:w-10 max-sm:px-0")} onClick={copyLink} data-tip="Copy a link with this view and your picks" aria-label="Copy link">
                <Icon name="link" size={15} />
                <span className="max-sm:hidden">Copy link</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <div
        ref={gridRef}
        role="list"
        aria-label={`${typeLabel} previews`}
        // Desktop previews need room (768px logical); phone previews (390px) pack denser.
        className={cx(
          "grid grid-cols-1",
          stage ? "gap-4" : view === "desktop" ? "gap-x-6 gap-y-14" : "gap-x-5 gap-y-12",
          view === "desktop" ? "lg:grid-cols-2" : stage ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
        )}
        onKeyDown={(e) => gridKeys(e, gridRef.current)}
      >
        {visible.map((e, i) => (
          <Tile
            key={e.id}
            entry={e}
            index={i}
            view={view}
            mode={mode}
            content={rowHeight(i)}
            own={ownHeight(e)}
            picked={picks.has(e.id)}
            previewOrigin={previewOrigin}
            themeParam={e.adapter === "registry" ? themeParam : null}
            themeOn={Boolean(theme)}
            openSignal={openAll}
            onOpen={post}
            typeLabel={typeLabel}
            compact={stage}
          />
        ))}
      </div>
      {!visible.length && (
        <div className="flex flex-col items-center gap-4 rounded-card bg-surface py-20 text-center">
          <p className="text-ui text-fg-muted">{only ? "Nothing shortlisted here yet" : "No entries for this filter"}</p>
          <button type="button" className={button("secondary", "md")} onClick={() => { setOnly(false); setFilter("all"); }}>Show all</button>
        </div>
      )}
    </div>
  );
}

/** Arrow keys move between tiles; Enter goes live and focuses the preview; Esc (handled above) closes all. */
function gridKeys(e: React.KeyboardEvent, grid: HTMLElement | null) {
  const tiles = [...(grid?.querySelectorAll<HTMLElement>("[data-entry]") ?? [])];
  const current = (e.target as HTMLElement).closest<HTMLElement>("[data-entry]");
  if (!current || e.target !== current) return;
  const i = tiles.indexOf(current);
  const cols = Math.max(1, Math.round((grid?.clientWidth ?? 1) / (current.clientWidth || 1)));
  const next = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + cols, ArrowUp: i - cols }[e.key];
  if (next !== undefined && tiles[next]) {
    e.preventDefault();
    tiles[next].focus();
  }
}

/** The library's own mark, or its initials on a quiet disc when it has none. */
function LibMark({ entry: e, size }: { entry: CompareEntry; size: "sm" | "md" }) {
  const cls = size === "md" ? "size-9 rounded-item" : "size-7 rounded-mini";
  if (e.logo) return <img src={e.logo} alt="" width={36} height={36} loading="lazy" className={cx("shrink-0 bg-surface-2 object-cover", cls)} />;
  const letters = e.library.replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return <span aria-hidden="true" className={cx("flex shrink-0 items-center justify-center bg-surface-2 font-mono text-2xs text-fg-muted", cls)}>{letters}</span>;
}

interface TileProps {
  entry: CompareEntry;
  index: number;
  view: View;
  mode: Mode;
  content: number;
  picked: boolean;
  previewOrigin: string;
  themeParam: string | null;
  themeOn: boolean;
  openSignal: number;
  onOpen: (type: "cmp:open" | "cmp:close") => void;
  typeLabel: string;
  compact?: boolean;
  /** This tile's own content height (logical px), used to centre it inside the row's stage. */
  own: number;
}

function Tile({ entry: e, index, view, mode, content, own, picked, previewOrigin, themeParam, themeOn, openSignal, typeLabel, compact = false }: TileProps) {
  const ref = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [live, setLive] = useState(false);
  const [ready, setReady] = useState(false);
  const [width, setWidth] = useState(0);
  const pendingOpen = useRef(false);

  const goLive = useCallback((pinned = false) => {
    if (!ref.current) return false;
    const ok = acquire(e.id, ref.current, () => { setLive(false); setReady(false); }, pinned);
    if (ok) setLive(true);
    return ok;
  }, [e.id]);

  useEffect(() => () => releaseSlot(e.id), [e.id]);

  // Live after 600ms in view (budget permitting), or right away on hover, focus or tap.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(([entry]) => {
      clearTimeout(timer);
      if (entry.isIntersecting && entry.intersectionRatio > 0.5) timer = setTimeout(() => goLive(), 600);
    }, { threshold: [0, 0.5, 1] });
    io.observe(el);
    return () => { io.disconnect(); clearTimeout(timer); };
  }, [goLive]);

  // Stage width → scale.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const ro = new ResizeObserver(() => setWidth(stage.clientWidth));
    ro.observe(stage);
    setWidth(stage.clientWidth);
    return () => ro.disconnect();
  }, []);

  // "Open all": visible tiles go live (pinned), then open once the preview says it's ready.
  useEffect(() => {
    if (!openSignal || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return;
    if (!goLive(true)) return;
    pendingOpen.current = true;
    if (ready) {
      frameRef.current?.contentWindow?.postMessage({ type: "cmp:open" }, previewOrigin);
      pendingOpen.current = false;
    }
  }, [openSignal]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow || event.data?.type !== "cmp:ready") return;
      setReady(true);
      // The thumbnail showed this overlay open, so the live preview opens to match.
      if (e.autoOpen && view === "desktop") pendingOpen.current = true;
      if (pendingOpen.current) {
        pendingOpen.current = false;
        setTimeout(() => frameRef.current?.contentWindow?.postMessage({ type: "cmp:open" }, previewOrigin), 120);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [previewOrigin, view, e.autoOpen]);

  const logical = VIEW_WIDTH[view];
  const scale = width ? Math.min(1, width / logical) : 1;
  const params = new URLSearchParams({ mode });
  if (themeParam) params.set("theme", themeParam);
  const src = `${previewOrigin}/${e.path}?${params}`;
  // Phone thumbnails are captured at 390px; desktop at 1024px and centred, so crop to 768 logical.
  const thumb = `${previewOrigin}/${view === "phone" ? e.thumbs.phone : e.thumbs[mode]}`;
  // Sized in CSS (container query units) so server HTML has the right geometry before hydration.
  const scaled = (px: number) => `min(${px}px, ${((px / logical) * 100).toFixed(3)}cqw)`;
  const stageHeightCss = scaled(content);
  // Centre the component vertically in the shared row height (both thumbnail and live frame).
  const topCss = `max(0px, calc((${scaled(content)} - ${scaled(own)}) / 2 - ${scaled(16)}))`;
  const thumbWidthCss = view === "phone" ? `min(${logical}px, 100%)` : `min(${THUMB_CAPTURE_WIDTH}px, ${((THUMB_CAPTURE_WIDTH / logical) * 100).toFixed(3)}%)`;
  const parts = factsLine(e);
  const [copying, setCopying] = useState(false);

  const copyCode = async () => {
    setCopying(true);
    try {
      const res = await fetch(`${previewOrigin}/${e.sourceFile}`);
      const data = (await res.json()) as { files: { path: string; content: string }[] };
      await copyText(bundleSource({ library: e.library, author: e.author, licence: e.licence, source: e.homepage, item: e.title }, data.files, e.adapter === "html" ? "html" : "js"), "Code copied with credit");
    } catch {
      toast("Couldn't load the code. Try the component page.");
    } finally {
      setCopying(false);
    }
  };

  const star = (
    <button
      type="button"
      aria-pressed={picked}
      aria-label={picked ? `Remove ${e.library} from shortlist` : `Shortlist ${e.library}`}
      data-tip={picked ? "Remove from shortlist" : "Add to shortlist"}
      onClick={() => {
        const on = shortlist.toggle(e.id);
        toast(on ? `${e.library} shortlisted` : `${e.library} removed`, on ? "ok" : "default");
      }}
      className={iconButton("ghost", "sm", cx("tip-end", picked && "text-star hover:text-star"))}
    >
      <Icon name="star" size={16} filled={picked} />
    </button>
  );

  return (
    <div
      ref={ref as React.RefObject<HTMLDivElement>}
      role="listitem"
      tabIndex={0}
      data-entry={e.id}
      aria-label={`${e.library}: ${e.title}`}
      onPointerEnter={() => goLive()}
      onFocus={(ev) => ev.target === ev.currentTarget && goLive()}
      onKeyDown={(ev) => {
        if (ev.key === "Enter" && ev.target === ev.currentTarget) {
          ev.preventDefault();
          goLive(true);
          setTimeout(() => frameRef.current?.focus(), 50);
        }
      }}
      // No card around the tile: the preview stage is the object, name above and actions below
      // sit on the page (21st.dev's grid), so there is never a frame inside a frame.
      className={cx("group/tile flex min-w-0 flex-col [container-type:inline-size] outline-offset-4", compact ? "rounded-tile" : "rounded-card")}
    >
      <header className={cx("flex items-center", compact ? "gap-2.5 px-0.5 pb-2.5" : "gap-3 px-1 pb-3.5")}>
        <LibMark entry={e} size={compact ? "sm" : "md"} />
        <div className="min-w-0 flex-1">
          <a href={e.libraryUrl} className={cx("block truncate font-semibold tracking-[-0.01em] text-fg transition-colors hover:text-accent-ink", compact ? "text-sm" : "text-ui leading-6")}>{e.library}</a>
          {!compact && (
            <a href={e.componentUrl} className="block truncate text-meta text-fg-subtle transition-colors hover:text-fg-muted">{e.title}</a>
          )}
        </div>
        {star}
      </header>

      <div
        ref={stageRef}
        className={cx(
          "relative overflow-hidden bg-stage shadow-tile transition-[height,box-shadow] duration-300 ease-out group-hover/tile:shadow-lift motion-reduce:transition-none",
          compact ? "rounded-tile" : "rounded-card",
        )}
        // Painted in the preview's own background so the thumbnail and frame blend into the stage.
        // Phone thumbnails are captured in light mode only, so until the live frame is ready the
        // stage matches the thumbnail rather than the requested mode.
        style={{ height: stageHeightCss, backgroundColor: e.tone?.[view === "phone" && !ready ? "light" : mode] }}
      >
        {/* The thumbnail stays underneath, so swapping to live never flashes. */}
        <img
          src={thumb}
          alt=""
          loading={index < 4 ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          className={cx("pointer-events-none absolute left-1/2 max-w-none -translate-x-1/2 select-none transition-opacity duration-300", ready ? "opacity-0" : "opacity-100")}
          style={{ width: thumbWidthCss, top: topCss }}
        />
        {live && (
          <iframe
            ref={frameRef}
            src={src}
            title={`${e.library} ${typeLabel.toLowerCase()}, live preview`}
            // Previews live on their own origin, so allow-same-origin keeps that origin (module scripts,
            // storage, origin-checked height messages) without giving the frame access to this page.
            sandbox="allow-scripts allow-same-origin"
            loading="eager"
            className={cx("absolute origin-top-left border-0 transition-opacity duration-300", ready ? "opacity-100" : "opacity-0")}
            style={{ top: topCss, width: logical, height: FRAME_HEIGHT, transform: `scale(${scale})`, left: width ? Math.max(0, (width - logical * scale) / 2) : 0 }}
          />
        )}
        {!compact && (
          <span className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-bg/75 px-2.5 py-1 font-mono text-2xs text-fg-muted opacity-0 backdrop-blur-md transition-opacity group-hover/tile:opacity-100">
            {logical}px{scale < 1 ? `  ${Math.round(scale * 100)}%` : ""}
          </span>
        )}
        {themeOn && e.adapter !== "registry" && (
          <span className="absolute top-3 left-3 rounded-full bg-bg/80 px-2.5 py-1 text-2xs text-fg-muted backdrop-blur-md">Theme not available</span>
        )}
      </div>

      {!compact && (
        <div className="flex items-start gap-3 px-1 pt-4">
          {/* The facts line toggles Details; Copy install sits at the end of the same row. */}
          <details className="group min-w-0 flex-1 text-meta">
            <summary className="flex min-h-8 min-w-0 cursor-pointer list-none items-center gap-3 text-fg-muted transition-colors hover:text-fg [&::-webkit-details-marker]:hidden">
              <span className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
                {parts.map((p, i) => (
                  <span key={p} className={i === 0 ? "font-medium whitespace-nowrap text-fg" : "whitespace-nowrap @max-md:hidden"}>{p}</span>
                ))}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-fg-subtle group-hover:text-fg-muted">
                <span className="@max-[18rem]:sr-only">Details</span>
                <Icon name="chevronDown" size={14} className="transition-transform duration-200 group-open:rotate-180" />
              </span>
            </summary>
            <div className="mt-3 rounded-tile bg-surface p-4">
              <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-2 text-fg-muted">
                <dt className="text-fg-subtle">Engine</dt>
                <dd>{e.facts.engines.join(", ") || "None"}</dd>
                <dt className="text-fg-subtle">Packages</dt>
                <dd className="break-words">{e.facts.packages.length ? e.facts.packages.map((p) => `${p}${e.facts.versions[p] ? `@${e.facts.versions[p]}` : ""}`).join(", ") : "None"}</dd>
                <dt className="text-fg-subtle">Size</dt>
                <dd>{e.sizeKB ? `${e.sizeKB} KB gzipped` : "Not measured"}</dd>
                <dt className="text-fg-subtle">Licence</dt>
                <dd>{e.licence}</dd>
                <dt className="text-fg-subtle">Registry item</dt>
                <dd className="font-mono text-xs break-all">{e.item}</dd>
                {e.author && (
                  <>
                    <dt className="text-fg-subtle">Author</dt>
                    <dd>{e.author}</dd>
                  </>
                )}
                <dt className="text-fg-subtle">Install</dt>
                <dd className="font-mono text-xs break-all">{e.install}</dd>
                {e.homepage && (
                  <>
                    <dt className="text-fg-subtle">Source</dt>
                    <dd>
                      <a href={e.homepage} className="inline-flex items-center gap-1 text-fg underline decoration-line-strong underline-offset-4 hover:decoration-accent">
                        {new URL(e.homepage).hostname.replace(/^www\./, "")}
                        <Icon name="arrowUpRight" size={12} />
                      </a>
                    </dd>
                  </>
                )}
              </dl>
              <button type="button" className={button("secondary", "sm", "mt-4")} onClick={copyCode} disabled={copying} aria-label="Copy code" data-tip="Copies every file, with a credit header">
                <Icon name="code" size={14} />
                Copy code
              </button>
            </div>
          </details>
          <button type="button" className={button("secondary", "sm", "tip-end @max-[20rem]:w-8 @max-[20rem]:px-0")} data-copy={e.install} data-copy-toast="Install command copied" data-tip={e.install} aria-label="Copy install">
            <Icon name="copy" size={14} />
            <span className="@max-[20rem]:sr-only">Copy install</span>
          </button>
        </div>
      )}
    </div>
  );
}
