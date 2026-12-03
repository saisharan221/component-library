// `/search?q=`: the shareable, full-page version of ⌘K. Results come from the same catalog search,
// grouped so the honest order reads at a glance: comparisons, live components, libraries with live
// previews, then libraries that are only indexed (badged, so nobody opens an empty demo).
// Typing stays local and instant; the URL (and the loader) catch up once the reader pauses, and
// the previous results stay on screen until the new ones land, so the page never jumps.
import { cn, Icon, type IconName, input } from "@cc/ui";
import {
  createFileRoute,
  Link,
  type SearchSchemaInput,
  useRouterState,
} from "@tanstack/react-router";
import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { componentParams } from "../components/landing/primitives.tsx";
import { SiteLogo } from "../components/sites/SiteLogo.tsx";
import { fetchSearchResults } from "../lib/catalog.functions.ts";
import type { SearchHit } from "../lib/catalog.server.ts";
import { seo } from "../lib/seo.ts";
import { site } from "../lib/site.ts";
import { recents } from "../lib/store.ts";

const QUERY_MAX = 64;
const DEBOUNCE_MS = 250;

interface SearchPageSearch {
  q?: string;
}

export const Route = createFileRoute("/search")({
  validateSearch: (search: Record<string, unknown> & SearchSchemaInput): SearchPageSearch => {
    const q = typeof search.q === "string" ? search.q.trim().slice(0, QUERY_MAX) : "";
    return q ? { q } : {};
  },
  loaderDeps: ({ search }) => ({ q: search.q ?? "" }),
  loader: ({ deps }) => fetchSearchResults({ data: { q: deps.q } }),
  head: ({ loaderData }) => {
    const q = loaderData?.q ?? "";
    const head = seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: q ? `Search: ${q}` : "Search",
      description: q
        ? `Comparisons, live components and libraries matching “${q}” on ${site.SITE_NAME}.`
        : `Search ${site.SITE_NAME}: comparisons, live component previews and open-source UI libraries.`,
      path: "/search",
    });
    // Result pages are thin and endless; keep them out of the index (links are still followed).
    return { ...head, meta: [...head.meta, { name: "robots", content: "noindex, follow" }] };
  },
  component: SearchPage,
});

function SearchPage() {
  const data = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const loading = useRouterState({ select: (s) => s.isLoading });
  const inputRef = useRef<HTMLInputElement>(null);

  // Typing stays local (zero lag); the URL catches up once the reader pauses.
  const [query, setQuery] = useState(search.q ?? "");
  const synced = useRef(search.q ?? "");
  useEffect(() => {
    // Back/forward or a shared link changed ?q= underneath us.
    const urlQ = search.q ?? "";
    if (urlQ !== synced.current) {
      synced.current = urlQ;
      setQuery(urlQ);
    }
  }, [search.q]);

  const commit = (value: string, replace = true) => {
    const q = value.trim().slice(0, QUERY_MAX);
    synced.current = q;
    navigate({ search: q ? { q } : {}, replace, resetScroll: false });
  };

  // `commit` is recreated each render; the debounce only cares about the text.
  useEffect(() => {
    if (query.trim() === synced.current) return;
    const timer = setTimeout(() => commit(query), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  // An empty landing focuses the box; a shared results link shouldn't pop a phone keyboard.
  useEffect(() => {
    if (!synced.current) inputRef.current?.focus();
  }, []);

  // Remember searches people actually landed on, like ⌘K does.
  useEffect(() => {
    if (data.q && data.results.length) recents.push(data.q);
  }, [data.q, data.results.length]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    commit(query, false);
  };

  const groups = useMemo(() => {
    const by = (kind: SearchHit["kind"]) => data.results.filter((h) => h.kind === kind);
    const libs = by("library");
    return {
      compare: by("compare"),
      component: by("component"),
      site: by("site"),
      liveLibs: libs.filter((h) => h.hasPreviews !== false),
      indexedLibs: libs.filter((h) => h.hasPreviews === false),
    };
  }, [data.results]);

  const q = data.q;
  const total = data.results.length;
  const typing = query.trim() !== q;
  const busy = loading || typing;

  return (
    <div className="frame pt-14 pb-10">
      <p className="meta-label">Search</p>
      <h1 className="mt-3 text-4xl leading-[1.05] font-medium tracking-[-0.04em] break-words sm:text-5xl">
        {q ? (
          <>
            Results for <span className="text-fg-muted">“{q}”</span>
          </>
        ) : (
          "Search the catalog"
        )}
      </h1>

      <search className="mt-8 block max-w-2xl">
        <form onSubmit={onSubmit}>
          <div className="relative">
            <Icon
              name="search"
              size={16}
              className={cn(
                "pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 transition-colors",
                busy ? "animate-pulse text-accent-ink" : "text-fg-subtle",
              )}
            />
            <input
              ref={inputRef}
              type="search"
              name="q"
              className={cn(
                input,
                "h-12 pr-12 pl-11 text-base [&::-webkit-search-cancel-button]:hidden",
              )}
              placeholder="Search components, libraries, comparisons…"
              aria-label="Search the catalog"
              aria-busy={busy}
              maxLength={QUERY_MAX}
              spellCheck={false}
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery("");
                  commit("");
                  inputRef.current?.focus();
                }}
                className="absolute top-1/2 right-2.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-fg-subtle transition-colors hover:bg-surface-3 hover:text-fg"
              >
                <Icon name="x" size={15} />
              </button>
            )}
          </div>
        </form>
      </search>

      <p className="mt-4 min-h-6 text-sm text-fg-muted" aria-live="polite">
        {!q
          ? "Find a comparison, a live component or a library. Results open in one click."
          : total
            ? summary(groups)
            : busy
              ? "Searching…"
              : data.dbConfigured
                ? `No matches for “${q}”. Try a component type like “dialog” or a library name.`
                : "Search isn't available on this deployment (no catalog database)."}
      </p>

      <div
        className={cn(
          "transition-opacity duration-200 motion-reduce:transition-none",
          busy && total ? "opacity-60" : "opacity-100",
        )}
      >
        {groups.compare.length > 0 && (
          <Section title="Comparisons" count={groups.compare.length}>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {groups.compare.map((h) => (
                <li key={h.id} className="min-w-0">
                  <HitLink hit={h} className="h-full">
                    <HitBody hit={h} icon="layers" badge={<Pill tone="accent">Compare</Pill>} />
                  </HitLink>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {groups.component.length > 0 && (
          <Section title="Live components" count={groups.component.length}>
            <ul className="grid gap-2 md:grid-cols-2">
              {groups.component.map((h) => (
                <li key={h.id} className="min-w-0">
                  <HitLink hit={h}>
                    <HitBody hit={h} icon="grid" badge={<Pill tone="live">Live preview</Pill>} />
                  </HitLink>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {groups.site.length > 0 && (
          <Section title="Sites" count={groups.site.length}>
            <ul className="grid gap-2 md:grid-cols-2">
              {groups.site.map((h) => (
                <li key={h.id} className="min-w-0">
                  <HitLink hit={h}>
                    <HitBody hit={h} icon="desktop" />
                  </HitLink>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {groups.liveLibs.length + groups.indexedLibs.length > 0 && (
          <Section
            title="Libraries"
            count={groups.liveLibs.length + groups.indexedLibs.length}
            note={
              groups.indexedLibs.length > 0
                ? "Indexed-only libraries are listed with licence and source, without live previews yet."
                : undefined
            }
          >
            <ul className="grid gap-2 md:grid-cols-2">
              {[...groups.liveLibs, ...groups.indexedLibs].map((h) => (
                <li key={h.id} className="min-w-0">
                  <HitLink hit={h}>
                    <HitBody
                      hit={h}
                      icon="book"
                      sub={libSub(h)}
                      muted={h.hasPreviews === false}
                      badge={
                        h.hasPreviews === false ? (
                          <Pill tone="muted">Indexed only</Pill>
                        ) : h.previewCount ? (
                          <Pill tone="live">
                            {h.previewCount.toLocaleString("en")} live{" "}
                            {h.previewCount === 1 ? "preview" : "previews"}
                          </Pill>
                        ) : null
                      }
                    />
                  </HitLink>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {!total && data.popularSets.length > 0 && (
          <Section title={q ? "Popular comparisons instead" : "Popular comparisons"}>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {data.popularSets.map((s) => (
                <li key={s.type} className="min-w-0">
                  <Link
                    to="/compare/$type"
                    params={{ type: s.type }}
                    className={rowClass("h-full")}
                  >
                    <HitBody
                      hit={{
                        id: `compare:${s.type}`,
                        kind: "compare",
                        title: s.label,
                        sub: `${s.libraryCount} libraries side by side`,
                        url: "",
                      }}
                      icon="layers"
                      badge={<Pill tone="accent">Compare</Pill>}
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {(q || !data.popularSets.length) && (
          <p className="mt-14 text-sm text-fg-subtle">
            Looking for something broader? Browse{" "}
            <Link to="/compare" className={inlineLink}>
              all comparisons
            </Link>
            ,{" "}
            <Link to="/components" className={inlineLink}>
              component types
            </Link>{" "}
            or{" "}
            <Link to="/libraries" className={inlineLink}>
              the library directory
            </Link>
            .
          </p>
        )}
      </div>
    </div>
  );
}

const inlineLink =
  "text-fg-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-fg hover:decoration-accent";

function summary(groups: {
  compare: SearchHit[];
  component: SearchHit[];
  site: SearchHit[];
  liveLibs: SearchHit[];
  indexedLibs: SearchHit[];
}): string {
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const parts = [
    groups.compare.length && plural(groups.compare.length, "comparison", "comparisons"),
    groups.component.length && plural(groups.component.length, "live component", "live components"),
    groups.site.length && plural(groups.site.length, "site result", "site results"),
    groups.liveLibs.length &&
      plural(groups.liveLibs.length, "library with previews", "libraries with previews"),
    groups.indexedLibs.length &&
      plural(groups.indexedLibs.length, "indexed-only library", "indexed-only libraries"),
  ].filter(Boolean);
  return parts.join(" · ");
}

/** A library's sub-line without the preview count the badge already shows. */
function libSub(hit: SearchHit): string {
  return hit.sub
    .split(" · ")
    .filter((part) => part !== "Indexed only" && !/^[\d,]+ live previews?$/.test(part))
    .join(" · ");
}

function Section({
  title,
  count,
  note,
  children,
}: {
  title: string;
  count?: number;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-12" aria-label={title}>
      <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-xl font-semibold tracking-[-0.025em]">{title}</h2>
        {count ? <span className="text-sm text-fg-subtle tabular-nums">{count}</span> : null}
        {note && <p className="w-full text-meta text-fg-subtle">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function rowClass(extra?: string): string {
  return cn(
    "flex min-h-16 min-w-0 items-center gap-3 rounded-tile bg-surface px-3.5 py-3 shadow-tile transition-colors hover:bg-surface-2 focus-visible:bg-surface-2",
    extra,
  );
}

/** A typed router link for a hit (compare set, component or library), else a plain anchor. */
function HitLink({
  hit,
  className,
  children,
}: {
  hit: SearchHit;
  className?: string;
  children: ReactNode;
}) {
  const key = hit.id.slice(hit.id.indexOf(":") + 1);
  const cls = rowClass(className);
  if (hit.kind === "site") {
    const [slug = "", screen, part] = key.split("/");
    return (
      <Link
        to="/sites/$slug"
        params={{ slug }}
        search={screen && part ? { part: `${screen}/${part}` } : {}}
        className={cls}
      >
        {children}
      </Link>
    );
  }
  if (hit.kind === "compare") {
    return (
      <Link to="/compare/$type" params={{ type: key }} className={cls}>
        {children}
      </Link>
    );
  }
  if (hit.kind === "library") {
    return (
      <Link to="/libraries/$slug" params={{ slug: key }} className={cls}>
        {children}
      </Link>
    );
  }
  const params = componentParams(key);
  if (params) {
    return (
      <Link to="/c/$lib/$" params={params} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <a href={hit.url} className={cls}>
      {children}
    </a>
  );
}

function HitBody({
  hit,
  icon,
  badge,
  sub = hit.sub,
  muted = false,
}: {
  hit: SearchHit;
  icon: IconName;
  badge?: ReactNode;
  sub?: string;
  muted?: boolean;
}) {
  return (
    <>
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-item bg-surface-2",
          muted ? "text-fg-subtle" : "text-fg-muted",
        )}
      >
        {hit.logo ? (
          <SiteLogo name={hit.title} logo={hit.logo} size={20} />
        ) : (
          <Icon name={icon} size={15} />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn("block truncate text-sm font-medium", muted ? "text-fg-muted" : "text-fg")}
        >
          {hit.title}
        </span>
        {sub && <span className="block truncate text-xs text-fg-subtle">{sub}</span>}
      </span>
      {badge}
    </>
  );
}

function Pill({ tone, children }: { tone: "accent" | "live" | "muted"; children: ReactNode }) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-2xs font-medium tracking-wide whitespace-nowrap",
        tone === "accent" && "bg-accent-soft text-accent-ink",
        tone === "live" && "bg-surface-3 text-fg",
        tone === "muted" && "border border-line text-fg-subtle",
      )}
    >
      {children}
    </span>
  );
}
