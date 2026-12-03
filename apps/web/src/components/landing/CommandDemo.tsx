// One search for everything: the ⌘K palette's look, as a real search box on the page. While idle it
// types example queries and shows what the index actually returns for each (GET /api/search). The
// moment the reader focuses or types, it searches live (debounced, cancellable), with arrow keys and
// Enter to open a result. "Open full search" opens the real ⌘K palette.
import { button, buttonRow, cn, Icon, type IconName, kbd } from "@cc/ui";
import { useRouter } from "@tanstack/react-router";
import { animate } from "motion";
import { useEffect, useId, useRef, useState } from "react";
import type { SearchHit, SearchKind } from "../../lib/catalog.server.ts";
import { EASE_OUT, onceInView, reduceMotion, useReveal } from "../../lib/reveal.ts";
import { SplitText } from "./primitives.tsx";

export interface CommandDemoProps {
  previewCount: number;
  libraryCount: number;
  /** Example queries the idle box types out. */
  examples?: string[];
}

type Kind = SearchKind | "page";
interface Row {
  id: string;
  kind: Kind;
  title: string;
  sub: string;
  url: string;
}

const KIND_LABEL: Record<Kind, string> = {
  compare: "Compare",
  library: "Libraries",
  component: "Components",
  site: "Sites",
  page: "Go to",
};
const KIND_ICON: Record<Kind, IconName> = {
  compare: "layers",
  library: "book",
  component: "grid",
  site: "desktop",
  page: "arrowRight",
};
const ORDER: Kind[] = ["compare", "library", "component", "page"];

const SHORTCUTS: Row[] = [
  {
    id: "page:compare",
    kind: "page",
    title: "Compare components",
    sub: "All comparisons",
    url: "/compare",
  },
  { id: "page:libraries", kind: "page", title: "Libraries", sub: "Directory", url: "/libraries" },
  {
    id: "page:shortlist",
    kind: "page",
    title: "Your shortlist",
    sub: "Starred components",
    url: "/shortlist",
  },
  {
    id: "page:submit",
    kind: "page",
    title: "Submit a library",
    sub: "Submit, claim or opt out",
    url: "/submit",
  },
];

const DEFAULT_EXAMPLES = ["date picker", "dialog", "data table"];

/** Same-site paths only: search results navigate inside the app. */
const isLocalPath = (url: string) => url.startsWith("/") && !url.startsWith("//");

const cache = new Map<string, Row[]>();

async function search(q: string, signal?: AbortSignal): Promise<Row[]> {
  const key = q.trim().toLowerCase();
  const hit = cache.get(key);
  if (hit) return hit;
  const res = await fetch(`/api/search?q=${encodeURIComponent(key)}`, { signal });
  if (!res.ok) throw new Error(`search failed: ${res.status}`);
  const data = (await res.json()) as { results?: SearchHit[] };
  const rows = (Array.isArray(data.results) ? data.results : [])
    .filter((r) => typeof r?.url === "string" && isLocalPath(r.url))
    .slice(0, 12)
    .map((r) => ({ id: r.id, kind: r.kind, title: r.title, sub: r.sub, url: r.url }));
  cache.set(key, rows);
  return rows;
}

/** Results arrive together, the way a fast index does: a 30ms ripple, not a parade. Opacity and
 *  translate3d only, so the rows never repaint while they move. */
function ripple(list: HTMLElement | null) {
  if (!list || reduceMotion()) return;
  requestAnimationFrame(() => {
    list.querySelectorAll<HTMLElement>(".cmd-row").forEach((r, i) => {
      animate(
        r,
        { opacity: [0, 1], transform: ["translate3d(0, 6px, 0)", "translate3d(0, 0, 0)"] },
        { duration: 0.28, delay: i * 0.03, ease: EASE_OUT },
      ).then(() => {
        r.style.transform = "";
      });
    });
  });
}

/** A latch the idle demo waits on: `wait` resolves at once while open, or when `open(true)` is
 *  next called (no polling). */
type Gate = { wait: (signal: AbortSignal) => Promise<void>; open: (on: boolean) => void };
function gate(): Gate {
  let on = false;
  let waiters: Array<() => void> = [];
  return {
    open(next) {
      on = next;
      if (!on) return;
      const ready = waiters;
      waiters = [];
      for (const w of ready) w();
    },
    wait(signal) {
      if (signal.aborted) return Promise.reject(new DOMException("aborted", "AbortError"));
      if (on) return Promise.resolve();
      return new Promise<void>((resolve, reject) => {
        const done = () => {
          signal.removeEventListener("abort", onAbort);
          resolve();
        };
        const onAbort = () => {
          waiters = waiters.filter((w) => w !== done);
          reject(new DOMException("aborted", "AbortError"));
        };
        waiters.push(done);
        signal.addEventListener("abort", onAbort, { once: true });
      });
    },
  };
}

const sleep = (ms: number, signal: AbortSignal) => {
  if (signal.aborted) return Promise.reject(new DOMException("aborted", "AbortError"));
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(t);
      reject(new DOMException("aborted", "AbortError"));
    };
    const t = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
};

export function CommandDemo({
  previewCount,
  libraryCount,
  examples = DEFAULT_EXAMPLES,
}: CommandDemoProps) {
  const router = useRouter();
  const ref = useReveal<HTMLElement>();
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [engaged, setEngaged] = useState(false);
  const exampleKey = examples.join("\n");
  const [typed, setTyped] = useState(examples[0] ?? "");
  const [rows, setRows] = useState<Row[]>(SHORTCUTS);
  const [rowsQuery, setRowsQuery] = useState("");
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);

  // Idle: type each example and show its real results, the highlight stepping down once.
  useEffect(() => {
    if (engaged) return;
    const box = boxRef.current;
    if (!box) return;
    const queries = exampleKey.split("\n").filter(Boolean);
    const ctrl = new AbortController();
    const { signal } = ctrl;
    const showFor = async (q: string) => {
      try {
        const found = await search(q, signal);
        if (!signal.aborted) setRows(found.length ? found : SHORTCUTS);
      } catch {
        if (!signal.aborted) setRows(SHORTCUTS);
      }
    };
    // The demo only types while it can be seen: scrolled away, it parks
    // between steps and picks up where it left off when it comes back.
    const onScreen = gate();
    const io = new IntersectionObserver(([e]) => onScreen.open(Boolean(e?.isIntersecting)));
    io.observe(box);
    const loop = async () => {
      if (reduceMotion()) {
        const first = queries[0];
        if (first) {
          setTyped(first);
          await showFor(first);
        }
        return;
      }
      for (let round = 0; round < 6 && !signal.aborted; round++) {
        for (const q of queries) {
          if (signal.aborted) return;
          await onScreen.wait(signal);
          const list = listRef.current;
          if (list) animate(list, { opacity: 0.35 }, { duration: 0.2 });
          for (let i = 1; i <= q.length; i++) {
            setTyped(q.slice(0, i));
            await sleep(55 + Math.random() * 45, signal);
          }
          await showFor(q);
          if (list) animate(list, { opacity: 1 }, { duration: 0 });
          ripple(listRef.current);
          await sleep(650, signal);
          await onScreen.wait(signal);
          setActive(0);
          await sleep(450, signal);
          setActive(1);
          await sleep(1700, signal);
          await onScreen.wait(signal);
          setActive(-1);
        }
      }
    };
    const stop = onceInView(box, () => void loop().catch(() => undefined), 0.45);
    return () => {
      stop();
      io.disconnect();
      ctrl.abort();
    };
  }, [engaged, exampleKey]);

  // Live: debounced, cancellable search as the reader types.
  useEffect(() => {
    if (!engaged) return;
    const q = query.trim();
    if (!q) {
      setRows(SHORTCUTS);
      setRowsQuery("");
      setActive(0);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    setActive(-1);
    const t = setTimeout(() => {
      search(q, ctrl.signal)
        .then((found) => {
          if (ctrl.signal.aborted) return;
          setRows(found);
          setRowsQuery(q);
          setActive(found.length ? 0 : -1);
          ripple(listRef.current);
        })
        .catch(() => {
          if (!ctrl.signal.aborted) {
            setRows([]);
            setRowsQuery(q);
          }
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
    }, 160);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query, engaged]);

  const engage = () => {
    if (engaged) return;
    setEngaged(true);
    setActive(query ? -1 : 0);
    if (!query) {
      setRows(SHORTCUTS);
      setRowsQuery("");
    }
    if (listRef.current) listRef.current.style.opacity = "1";
  };

  const open = (row: Row | undefined) => {
    if (!row || !isLocalPath(row.url)) return;
    router.navigate({ href: row.url });
  };

  const resultsFresh = !engaged || (!loading && rowsQuery === query.trim());
  const groups = ORDER.map((kind) => ({ kind, hits: rows.filter((r) => r.kind === kind) })).filter(
    (g) => g.hits.length > 0,
  );
  const flat = groups.flatMap((g) => g.hits);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!flat.length || !resultsFresh) return;
      const d = e.key === "ArrowDown" ? 1 : -1;
      const next = (active + d + flat.length) % flat.length;
      setActive(next);
      listRef.current
        ?.querySelector<HTMLElement>(`[data-row="${next}"]`)
        ?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (!resultsFresh) return;
      open(flat[active] ?? flat[0]);
    } else if (e.key === "Escape") {
      setQuery("");
      inputRef.current?.blur();
    }
  };

  const activeRow = flat[active];
  let n = -1;

  return (
    // Not deferred (content-visibility): its accent glow reaches past the section's padding, and
    // the paint containment that comes with deferral would cut it off.
    <section ref={ref} className="frame py-16 md:py-28" aria-labelledby="cmd-title">
      <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-20">
        <div>
          <SplitText
            id="cmd-title"
            className="section-title max-w-[11ch]"
            lines={["Find anything in a keystroke."]}
          />
          <p
            className="mt-6 max-w-md text-lg leading-relaxed text-fg-muted"
            data-reveal=""
            data-reveal-delay="0.2"
          >
            {previewCount > 0
              ? `${previewCount.toLocaleString("en")} previews and ${libraryCount.toLocaleString("en")} libraries, one search away from any page.`
              : "Every library, component and comparison, one search away from any page."}
          </p>
          <div className={cn("mt-9", buttonRow)} data-reveal="" data-reveal-delay="0.3">
            <button
              type="button"
              className={button("primary", "lg")}
              onClick={() => window.dispatchEvent(new CustomEvent("cc:search"))}
            >
              Open full search
              <span className="ml-1 flex gap-1">
                <kbd className={kbd}>⌘</kbd>
                <kbd className={kbd}>K</kbd>
              </span>
            </button>
          </div>
        </div>

        <div ref={boxRef} className="cmd-demo" data-reveal="lead">
          <div className="p-2 pb-0">
            <label className="relative flex h-13 items-center gap-3 rounded-full bg-surface px-4.5">
              <Icon name="search" size={18} className="text-fg-subtle" />
              <span className="sr-only">Search components, libraries and comparisons</span>
              <input
                ref={inputRef}
                type="search"
                className="cmd-input text-ui"
                value={query}
                autoComplete="off"
                spellCheck={false}
                role="combobox"
                aria-expanded={flat.length > 0}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={engaged && activeRow ? `${listId}-${active}` : undefined}
                onFocus={engage}
                onPointerDown={engage}
                onChange={(e) => {
                  engage();
                  setQuery(e.target.value.slice(0, 64));
                }}
                onKeyDown={onKeyDown}
              />
              {!engaged && (
                <span
                  className="pointer-events-none absolute inset-y-0 left-[3.25rem] flex items-center text-ui text-fg"
                  aria-hidden="true"
                >
                  {typed}
                  <span className="cmd-caret" />
                </span>
              )}
              {loading ? (
                <span className="font-mono text-2xs text-fg-subtle">…</span>
              ) : (
                <span className={kbd} aria-hidden="true">
                  {engaged ? "↵" : "esc"}
                </span>
              )}
            </label>
          </div>
          <div
            ref={listRef}
            id={listId}
            className="cmd-list p-2"
            role="listbox"
            aria-label={engaged ? "Search results" : "Example results"}
          >
            {groups.length === 0 ? (
              <p className="px-3 pt-6 text-sm text-fg-subtle">
                {loading
                  ? "Searching…"
                  : `Nothing matches “${query.trim()}”. Try a component type like “dialog”.`}
              </p>
            ) : (
              groups.map((g) => (
                <div key={g.kind} className="mb-1">
                  <div className="meta-label px-3 pt-3 pb-1.5" aria-hidden="true">
                    {KIND_LABEL[g.kind]}
                  </div>
                  {g.hits.map((h) => {
                    n += 1;
                    const i = n;
                    return (
                      <div
                        key={h.id}
                        id={`${listId}-${i}`}
                        data-row={i}
                        role="option"
                        tabIndex={-1}
                        aria-selected={i === active}
                        className="cmd-row flex h-14 cursor-pointer items-center gap-3 rounded-tile px-3 transition-colors hover:bg-surface"
                        onPointerDown={(e) => e.preventDefault()}
                        onClick={() => open(h)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") open(h);
                        }}
                        onPointerEnter={() => engaged && setActive(i)}
                      >
                        <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-item bg-surface text-fg-muted">
                          <Icon name={KIND_ICON[h.kind]} size={15} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-fg">
                            {h.title}
                          </span>
                          <span className="block truncate text-xs text-fg-subtle">{h.sub}</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>
          <div className="flex items-center gap-5 px-5 pt-1 pb-3.5 text-xs text-fg-subtle max-sm:hidden">
            <span className="flex items-center gap-1.5">
              <span className={kbd}>↑</span>
              <span className={kbd}>↓</span>Move
            </span>
            <span className="flex items-center gap-1.5">
              <span className={kbd}>↵</span>Open
            </span>
            <span className="ml-auto flex items-center gap-1.5">
              <span className={kbd}>⌘</span>
              <span className={kbd}>K</span>Full search
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
