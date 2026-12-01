import MiniSearch, { type SearchResult } from "minisearch";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KIND_LABEL, SEARCH_OPTIONS, type SearchDoc } from "@/lib/search";
import { recents } from "@/lib/store";
import { kbd } from "@/lib/styles";
import { Icon } from "./Icon";

type Hit = Pick<SearchDoc, "id" | "kind" | "title" | "sub" | "url" | "thumb">;
const ORDER: SearchDoc["kind"][] = ["compare", "library", "component", "page"];
const PER_GROUP = { compare: 4, library: 5, component: 6, page: 3 };

let indexPromise: Promise<MiniSearch<SearchDoc>> | null = null;
function loadIndex() {
  indexPromise ??= fetch("/search-index.json")
    .then((r) => r.json())
    .then((data) => MiniSearch.loadJS<SearchDoc>(data.index, SEARCH_OPTIONS));
  return indexPromise;
}

/** ⌘K: keyboard-first, grouped results, recent picks remembered locally. */
export default function CommandMenu() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<MiniSearch<SearchDoc> | null>(null);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const recentIds = recents.use();

  const show = useCallback(() => {
    returnFocus.current = document.activeElement as HTMLElement;
    setOpen(true);
    loadIndex().then(setIndex);
  }, []);
  const hide = useCallback(() => {
    setOpen(false);
    setQuery("");
    setActive(0);
    returnFocus.current?.focus?.();
  }, []);

  // A shortcut pressed before hydration (counted by the inline script in Base.astro) opens on mount.
  useEffect(() => {
    if ((window as Window & { __ccSearch?: number }).__ccSearch) show();
  }, []);

  useEffect(() => {
    const onToggle = () => (open ? hide() : show());
    const onOpen = () => show();
    window.addEventListener("cc:search-toggle", onToggle);
    window.addEventListener("cc:search", onOpen);
    // Warm the index when the pointer heads for a search trigger.
    const warm = (e: Event) => (e.target as HTMLElement).closest?.("[data-search-trigger]") && loadIndex();
    document.addEventListener("pointerover", warm, { passive: true });
    return () => {
      window.removeEventListener("cc:search-toggle", onToggle);
      window.removeEventListener("cc:search", onOpen);
      document.removeEventListener("pointerover", warm);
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

  const groups = useMemo(() => {
    if (!index) return [] as { kind: SearchDoc["kind"]; hits: Hit[] }[];
    const q = query.trim();
    let hits: Hit[];
    if (!q) {
      const byId = recentIds.map((id) => index.getStoredFields(id) && ({ id, ...(index.getStoredFields(id) as Omit<Hit, "id">) })).filter(Boolean) as Hit[];
      return byId.length ? [{ kind: "page" as const, hits: byId, label: "Recent" }] : [];
    }
    const results = index.search(q, { boostDocument: (_id, _t, stored) => Number((stored as { boost?: number })?.boost ?? 1) }) as (SearchResult & Hit)[];
    hits = results.length ? results : (index.search(q, { combineWith: "OR" }) as (SearchResult & Hit)[]);
    return ORDER.map((kind) => ({ kind, hits: hits.filter((h) => h.kind === kind).slice(0, PER_GROUP[kind]) })).filter((g) => g.hits.length);
  }, [index, query, recentIds]);

  const flat = useMemo(() => groups.flatMap((g) => g.hits), [groups]);
  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const go = (hit: Hit) => {
    recents.push(hit.id);
    window.location.href = hit.url;
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, flat.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && flat[active]) {
      e.preventDefault();
      go(flat[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      hide();
    }
  };

  if (!open) return null;
  let n = -1;
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[12vh]" onKeyDown={onKeyDown}>
      <div className="absolute inset-0 bg-[var(--scrim)] backdrop-blur-sm animate-[fade-in_0.15s_ease]" onClick={hide} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-label="Search" className="relative w-full max-w-[640px] overflow-hidden rounded-card bg-bg-raised shadow-pop animate-[pop-in_0.22s_var(--ease-out)]">
        <div className="p-2 pb-0"><div className="flex h-13 items-center gap-3 rounded-full bg-surface px-4.5">
          <Icon name="search" size={18} className="text-fg-subtle" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search components, libraries, compare pages"
            className="h-full flex-1 bg-transparent text-ui text-fg outline-none placeholder:text-fg-subtle"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmdk-list"
            aria-activedescendant={flat[active] ? `cmdk-${active}` : undefined}
            aria-autocomplete="list"
            spellCheck={false}
          />
          <span className={kbd}>esc</span>
        </div></div>
        <div ref={listRef} id="cmdk-list" role="listbox" className="max-h-[min(60vh,520px)] overflow-y-auto overscroll-contain p-2">
          {!index && <p className="px-3 py-6 text-center text-sm text-fg-subtle">Loading index…</p>}
          {index && query.trim() && !flat.length && <p className="px-3 py-6 text-center text-sm text-fg-subtle">No matches for “{query.trim()}”</p>}
          {index && !query.trim() && !flat.length && <p className="px-3 py-6 text-center text-sm text-fg-subtle">Try “date picker”, “Aceternity” or “MUI”</p>}
          {groups.map((g) => (
            <div key={g.kind + ("label" in g ? "r" : "")} role="group" aria-label={"label" in g ? String(g.label) : KIND_LABEL[g.kind]} className="mb-1">
              <div className="px-3 pt-3 pb-1.5 meta-label">{"label" in g ? String(g.label) : KIND_LABEL[g.kind]}</div>
              {g.hits.map((h) => {
                n++;
                const i = n;
                return (
                  <a
                    key={h.id}
                    id={`cmdk-${i}`}
                    data-index={i}
                    role="option"
                    aria-selected={i === active}
                    href={h.url}
                    onMouseMove={() => setActive(i)}
                    onClick={(e) => {
                      e.preventDefault();
                      go(h);
                    }}
                    className={`flex h-14 items-center gap-3 rounded-tile px-3 transition-colors ${i === active ? "bg-surface" : ""}`}
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-item bg-surface text-fg-muted">
                      {h.thumb ? <img src={h.thumb} alt="" className="size-full object-cover" loading="lazy" /> : <Icon name={h.kind === "compare" ? "layers" : h.kind === "library" ? "book" : h.kind === "component" ? "grid" : "arrowRight"} size={15} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-fg">{h.title}</span>
                      {h.sub && <span className="block truncate text-xs text-fg-subtle">{h.sub}</span>}
                    </span>
                    {i === active && <span className={kbd}>↵</span>}
                  </a>
                );
              })}
            </div>
          ))}
        </div>
        <div className="flex items-center gap-5 px-5 pt-1 pb-3.5 text-xs text-fg-subtle max-sm:hidden" aria-hidden="true">
          <span className="flex items-center gap-1.5"><span className={kbd}>↑</span><span className={kbd}>↓</span>Move</span>
          <span className="flex items-center gap-1.5"><span className={kbd}>↵</span>Open</span>
          <span className="ml-auto flex items-center gap-1.5"><span className={kbd}>⌘</span><span className={kbd}>K</span>Toggle</span>
        </div>
      </div>
    </div>
  );
}
