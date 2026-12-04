// ⌘K: keyboard-first search over the catalog (GET /api/search), recent terms remembered locally.
// Empty query: recent searches, popular comparisons and quick navigation. Typing filters the local
// entries instantly while the catalog search runs behind a 150ms debounce (a newer keystroke
// aborts the request in flight); previous results stay on screen until fresh ones land, so the
// list never flickers. While searching, a last row (and ⌘↵) opens the shareable `/search?q=` page.
import { TELLS } from "@cc/core/design-playbook";
import { cn, Icon, type IconName, kbd } from "@cc/ui";
import { useRouter } from "@tanstack/react-router";
import { type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SearchHit, SearchKind } from "../lib/catalog.server.ts";
import { recents } from "../lib/store.ts";
import { SiteLogo } from "./sites/SiteLogo.tsx";

type GroupKey = "recent" | "popular" | SearchKind | "nav" | "all";
type Badge = "Compare" | "Library" | "Indexed" | "Component" | "Site" | "MCP" | "Page";

interface Hit {
  id: string;
  group: GroupKey;
  title: string;
  sub?: string;
  url?: string;
  icon: IconName;
  badge?: Badge;
  /** Extra words the local filter matches on. */
  keywords?: string;
  /** Recent searches fill the input instead of navigating. */
  term?: string;
  /** Site hits: the product's own icon instead of a glyph. */
  logo?: SearchHit["logo"];
}

const GROUP_LABEL: Record<GroupKey, (searching: boolean) => string> = {
  recent: () => "Recent searches",
  popular: () => "Popular comparisons",
  compare: () => "Comparisons",
  library: () => "Libraries",
  component: () => "Components",
  site: () => "Sites",
  nav: (searching) => (searching ? "Pages" : "Quick navigation"),
  all: () => "",
};
const EMPTY_ORDER: GroupKey[] = ["recent", "popular", "nav"];
// Comparisons and live components lead; libraries (live first, then indexed only) follow.
const SEARCH_ORDER: GroupKey[] = ["compare", "component", "site", "library", "nav", "all"];

const KIND_META: Record<SearchKind, { icon: IconName; badge: Badge }> = {
  compare: { icon: "layers", badge: "Compare" },
  library: { icon: "book", badge: "Library" },
  component: { icon: "grid", badge: "Component" },
  site: { icon: "desktop", badge: "Site" },
};

const BADGE_CLASS: Record<Badge, string> = {
  Compare: "bg-accent-soft text-accent-ink",
  Library: "bg-surface-2 text-fg-muted",
  Indexed: "border border-line text-fg-subtle",
  Component: "bg-surface-2 text-fg-muted",
  Site: "bg-surface-2 text-fg-muted",
  MCP: "bg-accent text-accent-fg",
  Page: "bg-surface-2 text-fg-subtle",
};

const POPULAR: Hit[] = (
  [
    ["dialog", "Dialog", "modal popup overlay"],
    ["date-picker", "Date picker", "calendar datepicker"],
    ["button", "Button", "cta"],
    ["tabs", "Tabs", "tab panel"],
    ["select", "Select", "dropdown combobox listbox"],
  ] as const
).map(([type, title, keywords]) => ({
  id: `compare:${type}`,
  group: "popular",
  title,
  sub: "Every library, side by side",
  url: `/compare/${type}`,
  icon: "layers",
  badge: "Compare",
  keywords,
}));

const QUICK_NAV: Hit[] = [
  {
    id: "nav:compare",
    group: "nav",
    title: "Compare components",
    sub: "All comparisons",
    url: "/compare",
    icon: "layers",
    badge: "Compare",
    keywords: "side by side",
  },
  {
    id: "nav:components",
    group: "nav",
    title: "Browse components",
    sub: "Every component type",
    url: "/components",
    icon: "grid",
    badge: "Component",
    keywords: "types catalog",
  },
  {
    id: "nav:libraries",
    group: "nav",
    title: "Browse libraries",
    sub: "The full directory",
    url: "/libraries",
    icon: "book",
    badge: "Library",
    keywords: "directory design systems",
  },
  {
    id: "nav:sites",
    group: "nav",
    title: "Sites",
    sub: "Real product UI, taken apart",
    url: "/sites",
    icon: "desktop",
    badge: "Site",
    keywords: "teardown real products grafana gitlab plausible built with",
  },
  {
    id: "nav:design",
    group: "nav",
    title: "Design workflow",
    sub: "References, tells and check_design for your agent",
    url: "/design",
    icon: "eye",
    badge: "MCP",
    keywords: "ai slop generated design playbook check_design tells references not ai looking",
  },
  {
    id: "nav:tells",
    group: "nav",
    title: "Tells of AI-generated UI",
    sub: `${TELLS.length} patterns, each with the AI default and the fix`,
    url: "/design/tells",
    icon: "eye",
    badge: "Page",
    keywords:
      "ai slop tells catalogue dots accent stripe eyebrow icon tiles gradient generated ui examples",
  },
  {
    id: "nav:mcp",
    group: "nav",
    title: "Connect MCP (OAuth 2.1)",
    sub: "Use Kesai from Claude, Cursor and other agents",
    url: "/#mcp",
    icon: "terminal",
    badge: "MCP",
    keywords: "ai agent claude cursor oauth model context protocol",
  },
  {
    id: "nav:blog",
    group: "nav",
    title: "Blog",
    sub: "Engineering & UI guides",
    url: "/blog",
    icon: "list",
    badge: "Page",
    keywords: "articles posts guides news engineering rss",
  },
  {
    id: "nav:shortlist",
    group: "nav",
    title: "Your shortlist",
    sub: "Starred components",
    url: "/shortlist",
    icon: "star",
    badge: "Page",
    keywords: "starred saved favourites favorites",
  },
  {
    id: "nav:submit",
    group: "nav",
    title: "Submit a library",
    sub: "Submit, claim or opt out",
    url: "/submit",
    icon: "arrowUpRight",
    badge: "Page",
    keywords: "add claim opt out correct",
  },
];

function matches(hit: Hit, q: string): boolean {
  return `${hit.title} ${hit.sub ?? ""} ${hit.keywords ?? ""}`.toLowerCase().includes(q);
}

function toHit(r: SearchHit): Hit {
  const hit: Hit = { ...r, group: r.kind, ...KIND_META[r.kind] };
  // Index-only libraries have no live demo; say so before the click.
  if (r.kind === "library" && r.hasPreviews === false) hit.badge = "Indexed";
  return hit;
}

/** The shareable results page for a query. */
export function searchPageUrl(query: string): string {
  const q = query.trim();
  return q ? `/search?q=${encodeURIComponent(q)}` : "/search";
}

/** Open the menu from anywhere (e.g. the header search button). */
export function openCommandMenu(): void {
  window.dispatchEvent(new CustomEvent("cc:search"));
}

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return Boolean(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)));
}

/** Pages offered in ⌘K: the blog entry only exists when a CMS is configured. */
function quickNav(cmsEnabled: boolean): Hit[] {
  return cmsEnabled ? QUICK_NAV : QUICK_NAV.filter((h) => h.id !== "nav:blog");
}

export function CommandMenu({ cmsEnabled = false }: { cmsEnabled?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  /** Highlighted row id; null means "the first row", so fresh results keep the top highlighted. */
  const [activeId, setActiveId] = useState<string | null>(null);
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
    setActiveId(null);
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

  // Debounced fetch; a newer keystroke aborts the request in flight. Results from the previous
  // query stay visible until the new ones arrive.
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
        if (controller.signal.aborted) return;
        setResults(Array.isArray(data.results) ? data.results : []);
        setFailed(false);
      } catch (error) {
        if ((error as Error).name === "AbortError" || controller.signal.aborted) return;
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

  const q = query.trim().toLowerCase();
  const groups = useMemo(() => {
    let hits: Hit[];
    let order: GroupKey[];
    if (!q) {
      order = EMPTY_ORDER;
      hits = [
        ...recentTerms.map(
          (term): Hit => ({
            id: `recent:${term}`,
            group: "recent",
            title: term,
            term,
            icon: "reload",
          }),
        ),
        ...POPULAR,
        ...quickNav(cmsEnabled),
      ];
    } else {
      order = SEARCH_ORDER;
      const remote = results.map(toHit);
      const seen = new Set(remote.map((h) => h.url));
      // Popular comparisons match instantly, before the catalog answers; dedupe once it does.
      const localCompare = POPULAR.filter((h) => matches(h, q) && !seen.has(h.url)).map(
        (h): Hit => ({ ...h, group: "compare" }),
      );
      const pages = quickNav(cmsEnabled).filter((h) => matches(h, q));
      const term = query.trim();
      const all: Hit = {
        id: "all:search",
        group: "all",
        title: `See all results for “${term}”`,
        url: searchPageUrl(term),
        icon: "search",
      };
      hits = [...remote, ...localCompare, ...pages, all];
    }
    return order
      .map((group) => ({ group, hits: hits.filter((h) => h.group === group) }))
      .filter((g) => g.hits.length);
  }, [q, query, results, recentTerms, cmsEnabled]);

  const flat = useMemo(() => groups.flatMap((g) => g.hits), [groups]);
  /** Rows that are actual matches (everything but the "See all results" row). */
  const matchCount = flat.filter((h) => h.group !== "all").length;
  const active = Math.max(activeId ? flat.findIndex((h) => h.id === activeId) : -1, 0);

  // A new query always starts from the top row.
  useEffect(() => setActiveId(null), [q]);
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
    setResults([]);
    setActiveId(null);
    const url = hit.url;
    void router.navigate({ href: url }).then(() => {
      // Same-page hash links (e.g. `/#mcp` from `/`) don't change the path; scroll explicitly.
      const hash = url.split("#")[1];
      if (hash) document.getElementById(hash)?.scrollIntoView({ behavior: "smooth" });
    });
  };

  const move = (to: number) => {
    if (!flat.length) return;
    const i = (to + flat.length) % flat.length;
    setActiveId(flat[i]?.id ?? null);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(active + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(active - 1);
    } else if ((e.key === "Home" || e.key === "End") && e.ctrlKey) {
      e.preventDefault();
      move(e.key === "Home" ? 0 : flat.length - 1);
    } else if (e.key === "Enter") {
      // ⌘↵ / Ctrl+↵ (or ↵ with nothing else to pick) opens the full results page.
      const all = flat.find((h) => h.group === "all");
      const hit = all && (e.metaKey || e.ctrlKey || !matchCount) ? all : flat[active];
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
  const searching = Boolean(q);
  const pending = searching && loading;
  let n = -1;
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[12vh] max-sm:pt-4">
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
            <Icon
              name="search"
              size={18}
              className={cn(
                "shrink-0 transition-colors",
                pending ? "animate-pulse text-accent-ink" : "text-fg-subtle",
              )}
            />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Search components, libraries, comparisons…"
              className="h-full min-w-0 flex-1 bg-transparent text-ui text-fg outline-none placeholder:text-fg-subtle"
              role="combobox"
              aria-expanded="true"
              aria-controls="cmdk-list"
              aria-activedescendant={flat[active] ? `cmdk-${active}` : undefined}
              aria-autocomplete="list"
              aria-busy={pending}
              spellCheck={false}
              maxLength={64}
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
                className="flex size-6 shrink-0 items-center justify-center rounded-full text-fg-subtle transition-colors hover:bg-surface-2 hover:text-fg"
              >
                <Icon name="x" size={14} />
              </button>
            )}
            <span className={cn(kbd, "shrink-0")}>esc</span>
          </div>
        </div>
        <div
          ref={listRef}
          id="cmdk-list"
          role="listbox"
          aria-label="Results"
          className="max-h-[min(60vh,520px)] overflow-y-auto overscroll-contain p-2"
        >
          {searching && failed && (
            <p className="px-3 pt-4 pb-2 text-center text-sm text-fg-subtle">
              Catalog search is unavailable right now.
            </p>
          )}
          {searching && !matchCount && !failed && (
            <p className="px-3 py-8 text-center text-sm text-fg-subtle">
              {pending ? "Searching…" : `No matches for “${query.trim()}”`}
            </p>
          )}
          {groups.map((g) => (
            <div
              key={g.group}
              role="presentation"
              className={cn(g.group === "all" && "mt-2 border-t border-line/60 pt-2")}
            >
              {g.group !== "all" && (
                <div className="meta-label px-3 pt-3 pb-1.5" aria-hidden="true">
                  {GROUP_LABEL[g.group](searching)}
                </div>
              )}
              {g.hits.map((h) => {
                n += 1;
                const i = n;
                const selected = i === active;
                return (
                  <div
                    key={h.id}
                    id={`cmdk-${i}`}
                    data-index={i}
                    role="option"
                    tabIndex={-1}
                    aria-selected={selected}
                    onMouseMove={() => {
                      if (!selected) setActiveId(h.id);
                    }}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => go(h)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") go(h);
                    }}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-tile px-3",
                      h.sub ? "h-14" : "h-11",
                      selected && "bg-surface",
                    )}
                  >
                    <span
                      className={cn(
                        "flex shrink-0 items-center justify-center rounded-item text-fg-muted",
                        h.sub ? "size-9" : "size-7",
                        selected ? "bg-surface-2 text-fg" : "bg-surface",
                      )}
                    >
                      {h.logo ? (
                        <SiteLogo name={h.title} logo={h.logo} size={20} />
                      ) : (
                        <Icon name={h.icon} size={15} />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block truncate text-sm font-medium",
                          h.group === "all" ? "text-accent-ink" : "text-fg",
                        )}
                      >
                        {h.title}
                      </span>
                      {h.sub && (
                        <span className="block truncate text-xs text-fg-subtle">{h.sub}</span>
                      )}
                    </span>
                    {h.badge && h.badge !== "Page" && (
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2 py-0.5 text-2xs font-medium tracking-wide",
                          BADGE_CLASS[h.badge],
                        )}
                      >
                        {h.badge}
                      </span>
                    )}
                    {h.group === "all" ? (
                      <span className="flex shrink-0 gap-1" aria-hidden="true">
                        <span className={kbd}>⌘</span>
                        <span className={kbd}>↵</span>
                      </span>
                    ) : (
                      <span
                        className={cn(kbd, "shrink-0", !selected && "invisible")}
                        aria-hidden="true"
                      >
                        ↵
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div
          className="flex items-center gap-5 border-t border-line/60 px-5 py-3 text-xs text-fg-subtle max-sm:hidden"
          aria-hidden="true"
        >
          <span className="flex items-center gap-1.5">
            <span className={kbd}>↑</span>
            <span className={kbd}>↓</span>Navigate
          </span>
          <span className="flex items-center gap-1.5">
            <span className={kbd}>↵</span>Open
          </span>
          <span className="flex items-center gap-1.5">
            <span className={kbd}>esc</span>Close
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
