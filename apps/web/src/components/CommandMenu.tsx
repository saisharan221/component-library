// ⌘K: keyboard-first search over the catalog (GET /api/search), recent terms remembered locally.
import { cn, Icon, type IconName, kbd } from "@cc/ui";
import { useRouter } from "@tanstack/react-router";
import { type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SearchHit, SearchKind } from "../lib/catalog.server.ts";
import { recents } from "../lib/store.ts";

type HitKind = SearchKind | "page" | "recent";
interface Hit {
  id: string;
  kind: HitKind;
  title: string;
  sub?: string;
  url?: string;
  /** Recent searches fill the input instead of navigating. */
  term?: string;
}

const KIND_LABEL: Record<HitKind, string> = {
  compare: "Compare",
  library: "Libraries",
  component: "Components",
  page: "Go to",
  recent: "Recent searches",
};
const KIND_ICON: Record<HitKind, IconName> = {
  compare: "layers",
  library: "book",
  component: "grid",
  page: "arrowRight",
  recent: "search",
};
const ORDER: HitKind[] = ["recent", "compare", "library", "component", "page"];

const QUICK_NAV: Hit[] = [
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

/** Open the menu from anywhere (e.g. the header search button). */
export function openCommandMenu(): void {
  window.dispatchEvent(new CustomEvent("cc:search"));
}

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return Boolean(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)));
}

export function CommandMenu() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const recentTerms = recents.use();

  const show = useCallback(() => {
    returnFocus.current = document.activeElement as HTMLElement | null;
    setOpen(true);
  }, []);
  const hide = useCallback(() => {
    setOpen(false);
    setQuery("");
    setResults([]);
    setActive(0);
    returnFocus.current?.focus?.();
  }, []);

  // ⌘K / Ctrl+K toggles; "/" opens when not typing.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) hide();
        else show();
      } else if (e.key === "/" && !open && !isTypingTarget(e.target)) {
        e.preventDefault();
        show();
      }
    };
    const onOpen = () => show();
    document.addEventListener("keydown", onKey);
    window.addEventListener("cc:search", onOpen);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("cc:search", onOpen);
    };
  }, [open, show, hide]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // Debounced fetch; a newer keystroke aborts the request in flight.
  useEffect(() => {
    const q = query.trim();
    if (!open || !q) {
      setResults([]);
      setLoading(false);
      setFailed(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
          headers: { accept: "application/json" },
        });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { results?: SearchHit[] };
        setResults(Array.isArray(data.results) ? data.results : []);
        setFailed(false);
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
        setResults([]);
        setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    let hits: Hit[];
    if (!q) {
      hits = [
        ...recentTerms.map((term) => ({
          id: `recent:${term}`,
          kind: "recent" as const,
          title: term,
          term,
        })),
        ...QUICK_NAV,
      ];
    } else {
      const pages = QUICK_NAV.filter((p) => p.title.toLowerCase().includes(q));
      hits = [...results, ...pages];
    }
    return ORDER.map((kind) => ({ kind, hits: hits.filter((h) => h.kind === kind) })).filter(
      (g) => g.hits.length,
    );
  }, [query, results, recentTerms]);

  const flat = useMemo(() => groups.flatMap((g) => g.hits), [groups]);
  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const go = (hit: Hit) => {
    if (hit.term) {
      setQuery(hit.term);
      inputRef.current?.focus();
      return;
    }
    if (!hit.url) return;
    if (query.trim()) recents.push(query);
    setOpen(false);
    setQuery("");
    router.navigate({ href: hit.url });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, flat.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      const hit = flat[active];
      if (hit) {
        e.preventDefault();
        go(hit);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      hide();
    }
  };

  if (!open) return null;
  const q = query.trim();
  let n = -1;
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[12vh]">
      <button
        type="button"
        aria-label="Close search"
        tabIndex={-1}
        className="absolute inset-0 cursor-default bg-scrim backdrop-blur-sm animate-[fade-in_0.15s_ease]"
        onClick={hide}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search"
        className="relative w-full max-w-[640px] overflow-hidden rounded-card bg-bg-raised shadow-pop animate-[pop-in_0.22s_var(--ease-out)]"
      >
        <div className="p-2 pb-0">
          <div className="flex h-13 items-center gap-3 rounded-full bg-surface px-4.5">
            <Icon name="search" size={18} className="text-fg-subtle" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Search components, libraries, compare pages"
              className="h-full flex-1 bg-transparent text-ui text-fg outline-none placeholder:text-fg-subtle"
              role="combobox"
              aria-expanded="true"
              aria-controls="cmdk-list"
              aria-activedescendant={flat[active] ? `cmdk-${active}` : undefined}
              aria-autocomplete="list"
              spellCheck={false}
              maxLength={64}
            />
            <span className={kbd}>esc</span>
          </div>
        </div>
        <div
          ref={listRef}
          id="cmdk-list"
          role="listbox"
          aria-label="Results"
          className="max-h-[min(60vh,520px)] overflow-y-auto overscroll-contain p-2"
        >
          {q && loading && !results.length && (
            <p className="px-3 py-6 text-center text-sm text-fg-subtle">Searching…</p>
          )}
          {q && failed && (
            <p className="px-3 py-6 text-center text-sm text-fg-subtle">
              Search is unavailable right now.
            </p>
          )}
          {q && !loading && !failed && !flat.length && (
            <p className="px-3 py-6 text-center text-sm text-fg-subtle">No matches for “{q}”</p>
          )}
          {groups.map((g) => (
            <div key={g.kind} role="presentation" className="mb-1">
              <div className="meta-label px-3 pt-3 pb-1.5">{KIND_LABEL[g.kind]}</div>
              {g.hits.map((h) => {
                n += 1;
                const i = n;
                return (
                  <div
                    key={h.id}
                    id={`cmdk-${i}`}
                    data-index={i}
                    role="option"
                    tabIndex={-1}
                    aria-selected={i === active}
                    onMouseMove={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => go(h)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") go(h);
                    }}
                    className={cn(
                      "flex h-14 cursor-pointer items-center gap-3 rounded-tile px-3 transition-colors",
                      i === active && "bg-surface",
                    )}
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-item bg-surface text-fg-muted">
                      <Icon name={KIND_ICON[h.kind]} size={15} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-fg">{h.title}</span>
                      {h.sub && (
                        <span className="block truncate text-xs text-fg-subtle">{h.sub}</span>
                      )}
                    </span>
                    {i === active && <span className={kbd}>↵</span>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div
          className="flex items-center gap-5 px-5 pt-1 pb-3.5 text-xs text-fg-subtle max-sm:hidden"
          aria-hidden="true"
        >
          <span className="flex items-center gap-1.5">
            <span className={kbd}>↑</span>
            <span className={kbd}>↓</span>Move
          </span>
          <span className="flex items-center gap-1.5">
            <span className={kbd}>↵</span>Open
          </span>
          <span className="ml-auto flex items-center gap-1.5">
            <span className={kbd}>⌘</span>
            <span className={kbd}>K</span>Toggle
          </span>
        </div>
      </div>
    </div>
  );
}

/** Header trigger: looks like a search field, opens the menu. */
export function SearchTrigger({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={openCommandMenu}
      className={cn(
        "inline-flex h-10 items-center gap-2.5 rounded-full bg-surface-2 pr-2 pl-4 text-sm text-fg-subtle transition-colors hover:bg-surface-3 hover:text-fg-muted",
        className,
      )}
      aria-label="Search (⌘K)"
    >
      <Icon name="search" size={15} />
      <span className="max-md:sr-only">Search</span>
      <span className={cn(kbd, "ml-3 max-md:hidden")}>⌘K</span>
    </button>
  );
}
