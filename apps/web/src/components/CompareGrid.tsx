// The compare grid: the same component from many libraries, side by side. Desktop/Phone scaled to
// fit with a width + zoom badge, Open all / Close all over postMessage, dark mode reloads previews
// with ?mode=dark, a shared row height from reported heights, and shortlist starring. Tiles start
// as thumbnails and only a few go live at once (see `live-frames` in @cc/core).
import {
  acquire,
  bundleSource,
  type CompareEntry,
  type CompareView,
  FRAME_HEIGHT,
  factsLine,
  MIN_STAGE,
  releaseSlot,
  THUMB_CAPTURE_WIDTH,
  unpinAll,
  VIEW_WIDTH,
} from "@cc/core";
import { button, chip, chipCount, cn, Icon, toggle } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { Children, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PREVIEW_SANDBOX } from "../lib/preview-sandbox.ts";
import { site } from "../lib/site.ts";
import { copyText, shortlist, toast } from "../lib/store.ts";
import { ShortlistToggle } from "./ShortlistButton.tsx";
import { encodeTheme, type PreviewTheme } from "./ThemePopover.tsx";
import { ViewMenu } from "./ViewMenu.tsx";

export type PreviewMode = "light" | "dark";
export type SourceFilter = "all" | "registry" | "npm" | "html";

export interface CompareState {
  view: CompareView;
  mode: PreviewMode;
  filter: SourceFilter;
  only: boolean;
  pick: string[];
}

export const DEFAULT_COMPARE_STATE: CompareState = {
  view: "desktop",
  mode: "light",
  filter: "all",
  only: false,
  pick: [],
};

const FILTERS: { value: SourceFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "registry", label: "shadcn registry" },
  { value: "npm", label: "npm package" },
  { value: "html", label: "HTML/CSS" },
];

type FrameMessage = "cmp:open" | "cmp:close";

export interface CompareGridProps {
  entries: CompareEntry[];
  typeLabel: string;
  previewOrigin?: string;
  /** "stage": compact mini-compare (no filters, URL state or shortlist bar). */
  variant?: "page" | "stage";
  /** Page variant: state owned by the router's search params. */
  state?: CompareState;
  onStateChange?: (patch: Partial<CompareState>) => void;
  /** Stage variant: link to the full comparison. */
  fullHref?: { type: string };
  /** Stage variant: heading shown in the same row as the controls. */
  stageTitle?: string;
  /** Stage variant: how many libraries the full comparison has, shown beside the heading. */
  stageCount?: number;
}

function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
}

const reducedMotion = () =>
  typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Preserve the reader's scroll position while frames focus themselves (opening a picker). */
function holdScroll(): void {
  const y = window.scrollY;
  const hold = () => window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior });
  window.addEventListener("scroll", hold);
  setTimeout(() => window.removeEventListener("scroll", hold), 500);
}

export function CompareGrid({
  entries,
  typeLabel,
  previewOrigin = site.PREVIEW_ORIGIN,
  variant = "page",
  state: controlled,
  onStateChange,
  fullHref,
  stageTitle,
  stageCount,
}: CompareGridProps) {
  const stage = variant === "stage";
  const [local, setLocal] = useState<CompareState>(DEFAULT_COMPARE_STATE);
  const state = !stage && controlled ? controlled : local;
  const update = useCallback(
    (patch: Partial<CompareState>) => {
      if (!stage && controlled && onStateChange) onStateChange(patch);
      else setLocal((s) => ({ ...s, ...patch }));
    },
    [stage, controlled, onStateChange],
  );
  const { view, mode, filter, only } = state;
  const origin = originOf(previewOrigin);

  const [theme, setTheme] = useState<PreviewTheme | null>(null);
  const [heights, setHeights] = useState<Record<string, number>>({});
  const [openSignal, setOpenSignal] = useState(0);
  const [opened, setOpened] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const gridRef = useRef<HTMLUListElement>(null);
  const saved = shortlist.use();

  // Picks from a shared link join the visitor's shortlist, so the link round-trips.
  const initialPick = useRef(state.pick);
  useEffect(() => {
    const ids = new Set(entries.map((e) => e.id));
    const missing = initialPick.current.filter((id) => ids.has(id) && !shortlist.has(id));
    if (missing.length) shortlist.replace([...shortlist.get(), ...missing]);
    setHydrated(true);
  }, [entries]);

  const picks = useMemo(
    () => entries.filter((e) => saved.includes(e.id)).map((e) => e.id),
    [saved, entries],
  );
  const pickSet = useMemo(() => new Set(picks), [picks]);

  // Shortlisted ids on this page live in the URL (?pick=), so "Copy link" shares them.
  const pickKey = picks.join(",");
  const urlPickKey = state.pick.join(",");
  useEffect(() => {
    if (!hydrated || stage || !controlled) return;
    if (pickKey !== urlPickKey) update({ pick: pickKey ? pickKey.split(",") : [] });
  }, [hydrated, stage, controlled, pickKey, urlPickKey, update]);

  const counts = useMemo(() => {
    const c: Record<SourceFilter, number> = { all: entries.length, registry: 0, npm: 0, html: 0 };
    for (const e of entries) if (e.adapter in c) c[e.adapter as SourceFilter] += 1;
    return c;
  }, [entries]);
  const visible = entries.filter(
    (e) => (filter === "all" || e.adapter === filter) && (!only || pickSet.has(e.id)),
  );

  // Heights reported by live previews (cmp:height); thumbnails fall back to the measured height.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin || event.data?.type !== "cmp:height") return;
      const height = Number(event.data.height);
      if (!Number.isFinite(height)) return;
      const frames = Array.from(gridRef.current?.querySelectorAll("iframe") ?? []);
      const frame = frames.find((f) => f.contentWindow === event.source);
      const id = frame?.closest<HTMLElement>("[data-entry]")?.dataset.entry;
      if (!id) return;
      const key = `${id}:${view}`;
      setHeights((h) => (h[key] === height ? h : { ...h, [key]: height }));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [origin, view]);

  // Tiles in the same row share a stage height (so fact rows align). Columns are measured.
  const [cols, setCols] = useState(1);
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const measure = () =>
      setCols(
        Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length),
      );
    const ro = new ResizeObserver(measure);
    ro.observe(grid);
    measure();
    return () => ro.disconnect();
  }, []);
  const ownHeight = (e: CompareEntry) =>
    Math.min(FRAME_HEIGHT, Math.max(48, heights[`${e.id}:${view}`] ?? e.height[view] ?? MIN_STAGE));
  const rowHeight = (i: number) => {
    const start = i - (i % cols);
    return Math.max(MIN_STAGE, ...visible.slice(start, start + cols).map((x) => ownHeight(x) + 32));
  };

  const post = useCallback(
    (type: FrameMessage) => {
      if (!origin) return;
      holdScroll();
      for (const frame of gridRef.current?.querySelectorAll<HTMLIFrameElement>("iframe[src]") ??
        []) {
        frame.contentWindow?.postMessage({ type }, origin);
      }
    },
    [origin],
  );

  const doOpenAll = () => {
    setOpened(true);
    // Bring the grid into view first, so there are visible tiles to open.
    const grid = gridRef.current;
    const top = grid?.getBoundingClientRect().top ?? 0;
    if (grid && top > window.innerHeight * 0.55) {
      window.scrollBy({ top: top - 140, behavior: reducedMotion() ? "auto" : "smooth" });
      setTimeout(() => setOpenSignal((n) => n + 1), reducedMotion() ? 50 : 450);
    } else setOpenSignal((n) => n + 1);
  };
  const doCloseAll = useCallback(() => {
    post("cmp:close");
    unpinAll();
    setOpened(false);
  }, [post]);

  // Esc closes every open preview.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && opened) doCloseAll();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [opened, doCloseAll]);

  const openToggle = (
    <button
      type="button"
      className={opened ? button("secondary", "md") : button(stage ? "primary" : "accent", "md")}
      aria-pressed={opened}
      onClick={opened ? doCloseAll : doOpenAll}
      data-tip={opened ? "Close every open preview (Esc)" : "Open every visible preview at once"}
    >
      <Icon name={opened ? "collapse" : "expand"} size={15} />
      {opened ? "Close all" : "Open all"}
    </button>
  );
  const phoneToggle = (
    <button
      type="button"
      className={toggle(view === "phone", "md", "max-sm:w-10 max-sm:px-0")}
      aria-pressed={view === "phone"}
      aria-label="Phone"
      onClick={() => update({ view: view === "phone" ? "desktop" : "phone" })}
      data-tip={
        view === "phone" ? "Back to desktop width (768px)" : "Preview at phone width (390px)"
      }
    >
      <Icon name="phone" size={15} />
      <span className="max-sm:sr-only">Phone</span>
    </button>
  );

  const copyLink = () => {
    copyText(
      window.location.href,
      picks.length ? `Link copied with ${picks.length} picks` : "Link copied",
    );
  };

  const themeParam = theme ? encodeTheme(theme) : null;

  return (
    <div>
      {stage && (
        <div className="mb-6 flex flex-wrap items-center gap-3">
          {stageTitle && (
            <h2 className="mr-auto flex w-full items-baseline gap-3 pl-1 text-xl font-semibold tracking-[-0.03em] text-fg sm:w-auto">
              {stageTitle}
              {stageCount ? (
                <span className="text-ui font-medium tracking-normal text-fg-subtle tabular-nums">
                  {stageCount} libraries
                </span>
              ) : null}
            </h2>
          )}
          {phoneToggle}
          {openToggle}
          {fullHref && (
            <Link
              to="/compare/$type"
              params={{ type: fullHref.type }}
              className={button("ghost", "md", cn("max-sm:hidden", !stageTitle && "ml-auto"))}
            >
              Full comparison
              <Icon name="arrowRight" size={15} />
            </Link>
          )}
        </div>
      )}

      {!stage && (
        <div className="tips-below sticky top-[var(--header-h)] z-30 -mx-[var(--frame-x)] mb-8 bg-bg/85 px-[var(--frame-x)] py-3 backdrop-blur-xl">
          <div className="flex flex-wrap items-center gap-3">
            {openToggle}
            {phoneToggle}
            <button
              type="button"
              className={toggle(mode === "dark", "md", "max-sm:w-10 max-sm:px-0")}
              aria-pressed={mode === "dark"}
              aria-label="Dark"
              onClick={() => update({ mode: mode === "dark" ? "light" : "dark" })}
              data-tip={
                mode === "dark"
                  ? "Back to each library's light mode"
                  : "Show every preview in dark mode"
              }
            >
              <Icon name="moon" size={15} />
              <span className="max-sm:sr-only">Dark</span>
            </button>
            <fieldset
              className="flex items-center gap-2 max-lg:order-last max-lg:-mx-[var(--frame-x)] max-lg:w-[calc(100%+var(--frame-x)*2)] max-lg:overflow-x-auto max-lg:px-[var(--frame-x)] max-lg:[scrollbar-width:none] lg:ml-4"
              aria-label="Filter by source"
            >
              {FILTERS.filter((f) => f.value === "all" || counts[f.value]).map((f) => (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={filter === f.value}
                  className={chip(filter === f.value)}
                  onClick={() => update({ filter: f.value })}
                >
                  {f.label}
                  <span className={chipCount(filter === f.value)}>{counts[f.value]}</span>
                </button>
              ))}
            </fieldset>
            <div className="ml-auto flex shrink-0 items-center gap-3">
              {theme && (
                <span className="inline-flex h-9 items-center rounded-full bg-accent-soft px-4 text-meta font-medium whitespace-nowrap text-accent-ink max-xl:hidden">
                  Your theme
                </span>
              )}
              <ViewMenu
                only={only}
                onOnly={(value) => update({ only: value })}
                picks={picks.length}
                theme={theme}
                onTheme={setTheme}
              />
              <button
                type="button"
                className={button("secondary", "md", "tip-end max-sm:w-10 max-sm:px-0")}
                onClick={copyLink}
                data-tip="Copy a link with this view and your picks"
                aria-label="Copy link"
              >
                <Icon name="link" size={15} />
                <span className="max-sm:hidden">Copy link</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ul
        ref={gridRef}
        aria-label={`${typeLabel} previews`}
        className={cn(
          "grid grid-cols-1",
          stage ? "gap-4" : view === "desktop" ? "gap-x-6 gap-y-14" : "gap-x-5 gap-y-12",
          view === "desktop"
            ? "lg:grid-cols-2"
            : stage
              ? "sm:grid-cols-2 lg:grid-cols-4"
              : "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
        )}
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
            origin={origin}
            themeParam={e.adapter === "registry" ? themeParam : null}
            themeOn={Boolean(theme)}
            openSignal={openSignal}
            typeLabel={typeLabel}
            compact={stage}
          />
        ))}
      </ul>
      {!visible.length && (
        <div className="flex flex-col items-center gap-4 rounded-card bg-surface py-20 text-center">
          <p className="text-ui text-fg-muted">
            {only ? "Nothing shortlisted here yet" : "No entries for this filter"}
          </p>
          <button
            type="button"
            className={button("secondary", "md")}
            onClick={() => update({ only: false, filter: "all" })}
          >
            Show all
          </button>
        </div>
      )}
    </div>
  );
}

/** The library's own mark, or its initials on a quiet disc when it has none. */
export function LibMark({
  name,
  logo,
  size = "md",
}: {
  name: string;
  logo?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const cls =
    size === "lg"
      ? "size-16 rounded-tile"
      : size === "md"
        ? "size-9 rounded-item"
        : "size-7 rounded-mini";
  if (logo) {
    return (
      <img
        src={logo}
        alt=""
        width={size === "lg" ? 64 : 36}
        height={size === "lg" ? 64 : 36}
        loading="lazy"
        decoding="async"
        className={cn("shrink-0 bg-surface-2 object-cover", cls)}
      />
    );
  }
  const letters = name
    .replace(/[^A-Za-z0-9 ]/g, "")
    .split(/\s+/)
    .map((w) => w[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center bg-surface-2 font-mono text-fg-muted",
        size === "lg" ? "text-base" : "text-2xs",
        cls,
      )}
    >
      {letters || "·"}
    </span>
  );
}

/** Class for a link inside `Breadcrumbs`. */
export const crumbLink = "shrink-0 transition-colors hover:text-fg";

/** "Compare / Dialog" trail: `trail` is the linked ancestors, `current` the page itself. */
export function Breadcrumbs({
  trail,
  current,
  className,
}: {
  trail: ReactNode[];
  current: string;
  className?: string;
}) {
  return (
    <nav aria-label="Breadcrumb" className={cn("min-w-0 text-meta text-fg-subtle", className)}>
      <ol className="flex min-w-0 items-center gap-2">
        {Children.map(trail, (node) => (
          <li className="flex shrink-0 items-center gap-2">
            {node}
            <span aria-hidden="true" className="text-fg-subtle/60">
              /
            </span>
          </li>
        ))}
        <li aria-current="page" className="min-w-0 truncate text-fg-muted">
          {current}
        </li>
      </ol>
    </nav>
  );
}

/** Items rendered per step in long grids and lists. */
export const PAGE_SIZE = 48;

/**
 * Progressive rendering for long lists: the first `page` items, then more on request. The limit
 * resets whenever `key` changes (new filters), without an extra render pass.
 */
export function useProgressive(key: string, page = PAGE_SIZE) {
  const [state, setState] = useState({ key, limit: page });
  const limit = state.key === key ? state.limit : page;
  return {
    limit,
    more: () => setState({ key, limit: limit + page }),
    all: () => setState({ key, limit: Number.POSITIVE_INFINITY }),
  };
}

/** "Show 48 more (120 remaining)" + "Show all" under a progressively rendered list. */
export function ShowMore({
  shown,
  total,
  page = PAGE_SIZE,
  noun,
  onMore,
  onAll,
}: {
  shown: number;
  total: number;
  page?: number;
  noun: string;
  onMore: () => void;
  onAll: () => void;
}) {
  const remaining = total - shown;
  if (remaining <= 0) return null;
  const next = Math.min(page, remaining);
  return (
    <div className="mt-10 flex flex-col items-center gap-3">
      <p className="text-meta text-fg-subtle tabular-nums">
        Showing {shown.toLocaleString("en")} of {total.toLocaleString("en")} {noun}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" className={button("secondary", "md")} onClick={onMore}>
          Show {next} more
          <span className="text-fg-subtle tabular-nums">
            ({remaining.toLocaleString("en")} remaining)
          </span>
        </button>
        {remaining > next && (
          <button type="button" className={button("ghost", "md")} onClick={onAll}>
            Show all
          </button>
        )}
      </div>
    </div>
  );
}

/** Live preview URL with mode/theme params, or "" when the entry has no preview path. */
export function previewSrc(
  path: string,
  params: Record<string, string | null | undefined>,
): string {
  if (!path) return "";
  try {
    const url = new URL(path);
    for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
    return url.toString();
  } catch {
    return "";
  }
}

/** Fetch an entry's source files (JSON `{ files: [{ path, content }] }` on the preview origin). */
export async function loadSourceFiles(
  entry: Pick<CompareEntry, "sourceFile">,
): Promise<{ path: string; content: string }[]> {
  if (!entry.sourceFile) throw new Error("no source file");
  const res = await fetch(entry.sourceFile);
  if (!res.ok) throw new Error(`source fetch failed: ${res.status}`);
  const data = (await res.json()) as { files?: { path: string; content: string }[] };
  if (!Array.isArray(data.files) || !data.files.length) throw new Error("no files");
  return data.files;
}

export function creditOf(e: CompareEntry) {
  return {
    library: e.library,
    author: e.author,
    licence: e.licence,
    source: e.homepage,
    item: e.title,
  };
}

const OPEN_LICENCE = /MIT|Apache|BSD|ISC|MPL/i;
const factPill =
  "inline-block h-6 max-w-[12rem] truncate rounded-full bg-surface px-2.5 text-2xs leading-6";

/**
 * Status cue on a live-capable stage: "Interact live" before the frame loads (a button, for touch
 * and keyboard), a pulsing "Loading live" while it boots, and "Live" once it answers.
 */
/** How long a live preview may load before we offer Retry instead of "Loading live…" forever. */
export const STALL_MS = 10_000;

/** True once `waiting` has held for STALL_MS; resets whenever `waiting` or `attempt` changes. */
export function useStalled(waiting: boolean, attempt: unknown): boolean {
  const [stalled, setStalled] = useState(false);
  useEffect(() => {
    setStalled(false);
    if (!waiting) return;
    const timer = setTimeout(() => setStalled(true), STALL_MS);
    return () => clearTimeout(timer);
  }, [waiting, attempt]);
  return stalled;
}

export function LiveCue({
  live,
  ready,
  onActivate,
  stalled = false,
  onRetry,
  href,
  className,
}: {
  live: boolean;
  ready: boolean;
  onActivate?: () => void;
  /** Live but never reported ready: offer Retry and the standalone preview. */
  stalled?: boolean;
  onRetry?: () => void;
  href?: string;
  className?: string;
}) {
  if (live && !ready && stalled) {
    return (
      <div
        role="status"
        className={cn(
          "absolute bottom-3 left-3 z-10 inline-flex h-8 items-center gap-1 rounded-full bg-bg/90 pr-1 pl-3 text-2xs font-medium text-fg-muted shadow-tile backdrop-blur-md",
          className,
        )}
      >
        Didn't load
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="ml-1 inline-flex h-6 items-center gap-1 rounded-full bg-surface-2 px-2.5 text-fg transition-colors hover:bg-surface-3"
          >
            <Icon name="reload" size={11} />
            Retry
          </button>
        )}
        {href && (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-fg transition-colors hover:bg-surface-2"
          >
            Open
            <Icon name="arrowUpRight" size={11} />
          </a>
        )}
      </div>
    );
  }
  const state = !live ? "idle" : ready ? "ready" : "loading";
  return (
    // One element throughout, so keyboard focus survives the idle → loading → ready swap.
    <button
      type="button"
      onClick={live ? undefined : onActivate}
      tabIndex={live ? -1 : 0}
      data-state={state}
      className={cn(
        "absolute bottom-3 left-3 z-10 inline-flex h-7 items-center gap-1.5 rounded-full bg-bg/85 px-3 text-2xs font-medium text-fg shadow-tile backdrop-blur-md transition-opacity duration-200",
        state === "idle" &&
          "opacity-0 group-hover/tile:opacity-100 group-hover/stage:opacity-100 focus-visible:opacity-100 max-md:opacity-100",
        state === "loading" && "pointer-events-none text-fg-muted",
        state === "ready" &&
          "pointer-events-none opacity-0 group-hover/tile:opacity-100 group-hover/stage:opacity-100",
        className,
      )}
    >
      {state === "idle" && <Icon name="play" size={11} />}
      {state === "loading" && (
        <span className="size-1.5 animate-pulse rounded-full bg-fg-subtle motion-reduce:animate-none" />
      )}
      {state === "ready" && <span className="size-1.5 rounded-full bg-accent" />}
      {state === "idle"
        ? "Interact live"
        : state === "loading"
          ? "Loading live…"
          : "Live · interact"}
    </button>
  );
}

interface TileProps {
  entry: CompareEntry;
  index: number;
  view: CompareView;
  mode: PreviewMode;
  /** Shared row stage height (logical px). */
  content: number;
  /** This tile's own content height (logical px), used to centre it inside the row's stage. */
  own: number;
  origin: string;
  themeParam: string | null;
  themeOn: boolean;
  openSignal: number;
  typeLabel: string;
  compact?: boolean;
}

function Tile({
  entry: e,
  index,
  view,
  mode,
  content,
  own,
  origin,
  themeParam,
  themeOn,
  openSignal,
  typeLabel,
  compact = false,
}: TileProps) {
  const ref = useRef<HTMLLIElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [live, setLive] = useState(false);
  const [ready, setReady] = useState(false);
  const [width, setWidth] = useState(0);
  const [copying, setCopying] = useState(false);
  const [copiedInstall, setCopiedInstall] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pendingOpen = useRef(false);
  const readyRef = useRef(false);
  readyRef.current = ready;
  // Bumped by Retry: remounts the frame so it loads from scratch.
  const [attempt, setAttempt] = useState(0);
  const stalled = useStalled(live && !ready, attempt);

  const src = previewSrc(e.path, { mode, theme: themeParam });
  const canGoLive = Boolean(src && origin);

  const goLive = useCallback(
    (pinned = false) => {
      if (!ref.current || !canGoLive) return false;
      const ok = acquire(
        e.id,
        ref.current,
        () => {
          setLive(false);
          setReady(false);
        },
        pinned,
      );
      if (ok) setLive(true);
      return ok;
    },
    [e.id, canGoLive],
  );

  useEffect(() => () => releaseSlot(e.id), [e.id]);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);

  // Live after 600ms in view (budget permitting), or right away on hover or focus.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (entry?.isIntersecting && entry.intersectionRatio > 0.5) {
          timer = setTimeout(() => goLive(), 600);
        }
      },
      { threshold: [0, 0.5, 1] },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimeout(timer);
    };
  }, [goLive]);

  // Stage width → scale.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // A new src (mode/theme change) reloads the frame; wait for its ready message again.
  useEffect(() => {
    setReady(false);
  }, [src]);

  // "Open all": visible tiles go live (pinned), then open once the preview says it's ready.
  useEffect(() => {
    if (!openSignal || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return;
    if (!goLive(true)) return;
    if (readyRef.current) {
      frameRef.current?.contentWindow?.postMessage({ type: "cmp:open" }, origin);
      pendingOpen.current = false;
    } else pendingOpen.current = true;
  }, [openSignal, goLive, origin]);

  useEffect(() => {
    let revealTimer: ReturnType<typeof setTimeout> | undefined;
    const onMessage = (event: MessageEvent) => {
      if (
        event.origin !== origin ||
        event.source !== frameRef.current?.contentWindow ||
        event.data?.type !== "cmp:ready"
      ) {
        return;
      }
      // The thumbnail showed this overlay open, so trigger cmp:open before revealing the iframe
      // (avoids flashing the closed trigger button between the open thumbnail and open frame).
      if (e.autoOpen && view === "desktop") pendingOpen.current = true;
      if (pendingOpen.current) {
        pendingOpen.current = false;
        frameRef.current?.contentWindow?.postMessage({ type: "cmp:open" }, origin);
        revealTimer = setTimeout(() => setReady(true), 320);
      } else {
        setReady(true);
      }
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(revealTimer);
    };
  }, [origin, view, e.autoOpen]);

  const logical = VIEW_WIDTH[view];
  const scale = width ? Math.min(1, width / logical) : 1;
  const thumb = view === "phone" ? e.thumbs.phone : e.thumbs[mode];
  // Sized in CSS (container query units) so server HTML has the right geometry before hydration.
  const scaled = (px: number) => `min(${px}px, ${((px / logical) * 100).toFixed(3)}cqw)`;
  const topCss = `max(0px, calc((${scaled(content)} - ${scaled(own)}) / 2 - ${scaled(16)}))`;
  const thumbWidthCss =
    view === "phone"
      ? `min(${logical}px, 100%)`
      : `min(${THUMB_CAPTURE_WIDTH}px, ${((THUMB_CAPTURE_WIDTH / logical) * 100).toFixed(3)}%)`;
  const base = factsLine(e)[0];
  const openLicence = OPEN_LICENCE.test(e.licence);

  const copyCode = async () => {
    setCopying(true);
    try {
      const files = await loadSourceFiles(e);
      await copyText(
        bundleSource(creditOf(e), files, site.SITE_NAME, e.adapter === "html" ? "html" : "js"),
        "Code copied with credit",
      );
    } catch {
      toast("Couldn't load the code. Try the component page.");
    } finally {
      setCopying(false);
    }
  };

  const copyInstall = async () => {
    if (!e.install) return;
    if (!(await copyText(e.install, "Install command copied"))) return;
    setCopiedInstall(true);
    clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopiedInstall(false), 1600);
  };

  return (
    <li
      ref={ref}
      data-entry={e.id}
      aria-label={`${e.library}: ${e.title}`}
      onPointerEnter={() => goLive()}
      onFocus={() => goLive()}
      className={cn(
        "group/tile flex min-w-0 flex-col [container-type:inline-size]",
        compact ? "rounded-tile" : "rounded-card",
      )}
    >
      <header
        className={cn("flex items-center", compact ? "gap-2.5 px-0.5 pb-2.5" : "gap-3 px-1 pb-3.5")}
      >
        <LibMark name={e.library} logo={e.logo} size={compact ? "sm" : "md"} />
        <div className="min-w-0 flex-1">
          <Link
            to="/libraries/$slug"
            params={{ slug: e.lib }}
            className={cn(
              "block truncate font-semibold tracking-[-0.01em] text-fg transition-colors hover:text-accent-ink",
              compact ? "text-sm" : "text-ui leading-6",
            )}
          >
            {e.library}
          </Link>
          {!compact && (
            <Link
              to="/c/$lib/$"
              params={{ lib: e.lib, _splat: e.item }}
              className="block truncate text-meta text-fg-subtle transition-colors hover:text-fg-muted"
            >
              {e.title}
            </Link>
          )}
        </div>
        <ShortlistToggle id={e.id} name={e.library} className="tip-end" />
      </header>

      <div
        ref={stageRef}
        className={cn(
          "relative overflow-hidden bg-stage shadow-tile ring-1 ring-transparent transition-[height,box-shadow] duration-300 ease-out group-hover/tile:shadow-lift group-hover/tile:ring-line-strong group-focus-within/tile:ring-line-strong motion-reduce:transition-none",
          compact ? "rounded-tile" : "rounded-card",
        )}
        // Painted in the preview's own background so the thumbnail and frame blend into the stage.
        style={{
          height: scaled(content),
          backgroundColor: e.tone?.[view === "phone" && !ready ? "light" : mode],
        }}
      >
        {thumb ? (
          <img
            src={thumb}
            alt=""
            loading={index < 4 ? "eager" : "lazy"}
            decoding="async"
            // Desktop cards are 2× captures; the intrinsic size reserves their ratio before load.
            {...(view === "desktop" ? { width: 1280, height: 800 } : {})}
            draggable={false}
            className={cn(
              "pointer-events-none absolute left-1/2 h-auto max-w-none -translate-x-1/2 select-none transition-opacity duration-300",
              ready ? "opacity-0" : "opacity-100",
            )}
            style={{
              width: thumbWidthCss,
              top: e.autoOpen && view === "desktop" ? 0 : topCss,
            }}
          />
        ) : (
          !live && (
            <span className="absolute inset-0 flex items-center justify-center text-meta text-fg-subtle">
              Preview loads on hover
            </span>
          )
        )}
        {live && src && (
          <iframe
            key={attempt}
            ref={frameRef}
            src={src}
            title={`${e.library} ${typeLabel.toLowerCase()}, live preview`}
            sandbox={PREVIEW_SANDBOX}
            loading="eager"
            className={cn(
              "absolute origin-top-left border-0 transition-opacity duration-300",
              ready ? "opacity-100" : "opacity-0",
            )}
            style={{
              top: e.autoOpen && view === "desktop" ? 0 : topCss,
              width: logical,
              height:
                e.autoOpen && view === "desktop"
                  ? Math.min(FRAME_HEIGHT, Math.max(content, 540))
                  : FRAME_HEIGHT,
              transform: `scale(${scale})`,
              left: width ? Math.max(0, (width - logical * scale) / 2) : 0,
            }}
          />
        )}
        {!compact && (
          <span className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-bg/75 px-2.5 py-1 font-mono text-2xs text-fg-muted opacity-0 backdrop-blur-md transition-opacity group-hover/tile:opacity-100">
            {logical}px{scale < 1 ? `  ${Math.round(scale * 100)}%` : ""}
          </span>
        )}
        {canGoLive && (
          <LiveCue
            live={live}
            ready={ready}
            onActivate={() => goLive(true)}
            stalled={stalled}
            onRetry={() => {
              setReady(false);
              setAttempt((n) => n + 1);
            }}
            href={src ?? undefined}
          />
        )}
        {themeOn && e.adapter !== "registry" && (
          <span className="absolute top-3 left-3 rounded-full bg-bg/80 px-2.5 py-1 text-2xs text-fg-muted backdrop-blur-md">
            Theme not available
          </span>
        )}
      </div>

      {!compact && (
        <div className="flex items-start gap-3 px-1 pt-4">
          <details className="group min-w-0 flex-1 text-meta">
            <summary className="flex min-h-8 min-w-0 cursor-pointer list-none items-center gap-3 text-fg-muted transition-colors hover:text-fg [&::-webkit-details-marker]:hidden">
              <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className={cn(factPill, "font-medium text-fg")} title="Headless base">
                  {base}
                </span>
                <span
                  className={cn(factPill, openLicence && "bg-accent-soft text-accent-ink")}
                  title={`Licence: ${e.licence}`}
                >
                  {e.licence}
                </span>
                {e.sizeKB ? (
                  <span className={cn(factPill, "font-mono tabular-nums")} title="Gzipped size">
                    {e.sizeKB} KB
                  </span>
                ) : null}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-fg-subtle group-hover:text-fg-muted">
                <span className="@max-[18rem]:sr-only">Details</span>
                <Icon
                  name="chevronDown"
                  size={14}
                  className="transition-transform duration-200 group-open:rotate-180"
                />
              </span>
            </summary>
            <div className="mt-3 rounded-tile bg-surface p-4">
              <EntryFacts entry={e} />
              <button
                type="button"
                className={button("secondary", "sm", "mt-4")}
                onClick={copyCode}
                disabled={copying || !e.sourceFile}
                data-tip="Copies every file, with a credit header"
              >
                <Icon name="code" size={14} />
                Copy code
              </button>
            </div>
          </details>
        </div>
      )}
      {!compact && e.install && (
        <div className="mx-1 mt-2.5 flex min-h-9 min-w-0 items-center gap-2 rounded-item border border-line/70 bg-surface py-1 pr-1 pl-3">
          <span
            aria-hidden="true"
            className="shrink-0 font-mono text-xs text-fg-subtle select-none"
          >
            $
          </span>
          <code className="min-w-0 flex-1 truncate font-mono text-xs text-fg" title={e.install}>
            {e.install}
          </code>
          <button
            type="button"
            onClick={copyInstall}
            aria-label={
              copiedInstall ? "Install command copied" : `Copy install command: ${e.install}`
            }
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-fg-subtle transition-colors hover:bg-surface-2 hover:text-fg"
          >
            <Icon
              name={copiedInstall ? "check" : "copy"}
              size={13}
              className={cn(copiedInstall && "text-accent-ink")}
            />
          </button>
        </div>
      )}
    </li>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** The measured facts for one entry, as a definition list. */
export function EntryFacts({ entry: e }: { entry: CompareEntry }) {
  const packages = e.facts.packages.length
    ? e.facts.packages
        .map((p) => `${p}${e.facts.versions[p] ? `@${e.facts.versions[p]}` : ""}`)
        .join(", ")
    : "None";
  return (
    <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-2 text-fg-muted">
      {e.facts.filesAdded ? (
        <>
          <dt className="text-fg-subtle">Files</dt>
          <dd className="tabular-nums">{e.facts.filesAdded}</dd>
        </>
      ) : null}
      <dt className="text-fg-subtle">Engine</dt>
      <dd>{e.facts.engines.join(", ") || "None"}</dd>
      <dt className="text-fg-subtle">Packages</dt>
      <dd className="break-words">{packages}</dd>
      <dt className="text-fg-subtle">Size</dt>
      <dd className="tabular-nums">{e.sizeKB ? `${e.sizeKB} KB gzipped` : "Not measured"}</dd>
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
      {e.install && (
        <>
          <dt className="text-fg-subtle">Install</dt>
          <dd className="font-mono text-xs break-all">{e.install}</dd>
        </>
      )}
      {e.homepage && (
        <>
          <dt className="text-fg-subtle">Source</dt>
          <dd>
            <a
              href={e.homepage}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-fg underline decoration-line-strong underline-offset-4 hover:decoration-accent"
            >
              {hostOf(e.homepage)}
              <Icon name="arrowUpRight" size={12} />
            </a>
          </dd>
        </>
      )}
    </dl>
  );
}
