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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        open ? hide() : show();
      }
    };
    const onOpen = () => show();
    window.addEventListener("keydown", onKey);
    window.addEventListener("cc:search", onOpen);
    // Warm the index when the pointer heads for a search trigger.
    const warm = (e: Event) => (e.target as HTMLElement).closest?.("[data-search-trigger]") && loadIndex();
    document.addEventListener("pointerover", warm, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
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
      <div className="absolute inset-0 bg-[var(--scrim)] backdrop-blur-[2px] animate-[fade-in_0.15s_ease]" onClick={hide} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-label="Search" className="relative w-full max-w-[640px] overflow-hidden rounded-[var(--radius-card)] bg-bg-raised shadow-[var(--shadow-pop)] animate-[pop-in_0.22s_var(--ease-out)]">
        <div className="flex h-14 items-center gap-3 border-b border-line px-4">
          <Icon name="search" size={18} className="text-fg-subtle" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search components, libraries, compare pages"
            className="h-full flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-subtle"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmdk-list"
            aria-activedescendant={flat[active] ? `cmdk-${active}` : undefined}
            aria-autocomplete="list"
            spellCheck={false}
          />
          <span className={kbd}>esc</span>
        </div>
        <div ref={listRef} id="cmdk-list" role="listbox" className="max-h-[min(60vh,520px)] overflow-y-auto overscroll-contain p-2">
          {!index && <p className="px-3 py-6 text-center text-sm text-fg-subtle">Loading index…</p>}
          {index && query.trim() && !flat.length && <p className="px-3 py-6 text-center text-sm text-fg-subtle">No matches for “{query.trim()}”</p>}
          {index && !query.trim() && !flat.length && <p className="px-3 py-6 text-center text-sm text-fg-subtle">Try “date picker”, “Aceternity” or “MUI”</p>}
          {groups.map((g) => (
            <div key={g.kind + ("label" in g ? "r" : "")} role="group" aria-label={"label" in g ? String(g.label) : KIND_LABEL[g.kind]} className="mb-1">
              <div className="px-3 pt-2 pb-1 label-mono">{"label" in g ? String(g.label) : KIND_LABEL[g.kind]}</div>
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
                    className={`flex h-12 items-center gap-3 rounded-[12px] px-3 transition-colors ${i === active ? "bg-surface-2" : ""}`}
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-surface text-fg-muted shadow-[inset_0_0_0_1px_var(--line)]">
                      {h.thumb ? <img src={h.thumb} alt="" className="size-full object-cover" loading="lazy" /> : <Icon name={h.kind === "compare" ? "layers" : h.kind === "library" ? "book" : h.kind === "component" ? "grid" : "arrowRight"} size={15} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-fg">{h.title}</span>
                      {h.sub && <span className="block truncate text-xs text-fg-subtle">{h.sub}</span>}
                    </span>
                    {i === active && <Icon name="arrowRight" size={15} className="text-fg-subtle" />}
                  </a>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
