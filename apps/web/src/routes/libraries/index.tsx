import { ADAPTER_LABELS, compactNumber } from "@cc/core";
import { chip, chipCount, cn, Icon, input, segment, segmented } from "@cc/ui";
import { createFileRoute, Link, type SearchSchemaInput } from "@tanstack/react-router";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { LibMark, ShowMore, useProgressive } from "../../components/CompareGrid.tsx";
import { fetchLibraries } from "../../lib/catalog.functions.ts";
import type { LibrarySummary } from "../../lib/catalog.server.ts";
import { seo } from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";

const SOURCES = ["registry", "npm", "html", "source", "index-only"] as const;
type Source = (typeof SOURCES)[number];
const LICENCES = [
  { value: "osi", label: "Open source" },
  { value: "allowlisted", label: "Allowlisted" },
  { value: "not-stated", label: "Not stated" },
  { value: "other", label: "Other" },
] as const;
type LicenceFilter = (typeof LICENCES)[number]["value"];
const SORTS = [
  { value: "featured", label: "Featured & previews" },
  { value: "stars", label: "Most stars" },
  { value: "az", label: "A–Z" },
] as const;
type Sort = (typeof SORTS)[number]["value"];
const SORT_VALUES = SORTS.map((s) => s.value);
const SEARCH_MAX = 80;
const SEARCH_DEBOUNCE_MS = 200;

interface LibrariesSearch {
  q?: string;
  source?: Source;
  licence?: LicenceFilter;
  previews?: boolean;
  /** Omitted for the default, "featured". */
  sort?: Exclude<Sort, "featured">;
}

function pick<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

export const Route = createFileRoute("/libraries/")({
  validateSearch: (search: Record<string, unknown> & SearchSchemaInput): LibrariesSearch => {
    const q = typeof search.q === "string" ? search.q.slice(0, SEARCH_MAX) : undefined;
    const sort = pick(search.sort, SORT_VALUES);
    return {
      ...(q ? { q } : {}),
      ...(pick(search.source, SOURCES) ? { source: pick(search.source, SOURCES) } : {}),
      ...(pick(
        search.licence,
        LICENCES.map((l) => l.value),
      )
        ? {
            licence: pick(
              search.licence,
              LICENCES.map((l) => l.value),
            ),
          }
        : {}),
      ...(search.previews === true || search.previews === "true" ? { previews: true } : {}),
      ...(sort && sort !== "featured" ? { sort } : {}),
    };
  },
  loader: () => fetchLibraries(),
  head: () =>
    seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: "UI component libraries",
      description:
        "A directory of open-source UI component libraries with licence, source, stars and live previews.",
      path: "/libraries",
    }),
  component: LibrariesIndex,
});

function matches(lib: LibrarySummary, needle: string): boolean {
  return [lib.name, lib.slug, lib.description ?? "", lib.author ?? ""].some((v) =>
    v.toLowerCase().includes(needle),
  );
}

const byName = (a: LibrarySummary, b: LibrarySummary) => a.name.localeCompare(b.name, "en");
const COMPARE: Record<Sort, (a: LibrarySummary, b: LibrarySummary) => number> = {
  // Richest first: featured, then anything with live previews; the server's ranking breaks ties
  // (Array#sort is stable, so returning 0 keeps it).
  featured: (a, b) =>
    Number(b.featured) - Number(a.featured) ||
    Number(b.previewCount > 0) - Number(a.previewCount > 0),
  stars: (a, b) => (b.stars ?? 0) - (a.stars ?? 0) || byName(a, b),
  az: byName,
};

function LibrariesIndex() {
  const { libraries, dbConfigured } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const setSearch = (patch: Partial<LibrariesSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true, resetScroll: false });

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
  useEffect(() => {
    if (query === synced.current) return;
    const timer = setTimeout(() => {
      synced.current = query;
      navigate({
        search: (prev) => ({ ...prev, q: query || undefined }),
        replace: true,
        resetScroll: false,
      });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, navigate]);

  const needle = useDeferredValue(query.trim().toLowerCase());
  const sort: Sort = search.sort ?? "featured";
  const filtered = useMemo(
    () =>
      libraries
        .filter(
          (l) =>
            (!needle || matches(l, needle)) &&
            (!search.source || l.adapter === search.source) &&
            (!search.licence || l.licenceClass === search.licence) &&
            (!search.previews || l.previewCount > 0),
        )
        .sort(COMPARE[sort]),
    [libraries, needle, search.source, search.licence, search.previews, sort],
  );
  const pages = useProgressive(
    [needle, search.source, search.licence, search.previews, sort].join("|"),
  );
  const shown = filtered.slice(0, pages.limit);

  const sourceCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of libraries) counts.set(l.adapter, (counts.get(l.adapter) ?? 0) + 1);
    return counts;
  }, [libraries]);
  const withPreviews = useMemo(
    () => libraries.filter((l) => l.previewCount > 0).length,
    [libraries],
  );
  const filtering = Boolean(needle || search.source || search.licence || search.previews);

  return (
    <div className="frame pt-14 pb-10">
      <p className="meta-label">Directory</p>
      <h1 className="mt-3 text-5xl leading-none font-medium tracking-[-0.045em] sm:text-6xl lg:text-4xl lg:tracking-[-0.035em]">
        Libraries
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-fg-muted">
        {libraries.length
          ? `${libraries.length} open-source UI libraries, ${withPreviews} with live previews.`
          : "Open-source UI component libraries, with licence, source and live previews."}
      </p>

      {libraries.length === 0 ? (
        <div className="hairline mt-12 rounded-stage p-8">
          <h2 className="text-xl font-semibold tracking-[-0.025em]">No libraries indexed yet</h2>
          <p className="mt-2 max-w-2xl text-fg-muted">
            {dbConfigured
              ? "Run the registry ingest to fill the directory."
              : "This deployment has no database configured."}{" "}
            Know a library that belongs here?{" "}
            <Link
              to="/submit"
              className="text-fg underline decoration-line-strong underline-offset-4"
            >
              Submit it
            </Link>
            .
          </p>
        </div>
      ) : (
        <>
          <div className="mt-10 flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:max-w-md sm:flex-1">
                <Icon
                  name="search"
                  size={16}
                  className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-fg-subtle"
                />
                <input
                  type="search"
                  className={cn(input, "pl-10")}
                  placeholder="Search libraries"
                  aria-label="Search libraries"
                  maxLength={SEARCH_MAX}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <button
                type="button"
                aria-pressed={Boolean(search.previews)}
                className={chip(Boolean(search.previews))}
                onClick={() => setSearch({ previews: search.previews ? undefined : true })}
              >
                <Icon name="eye" size={14} />
                Live previews only
                <span className={chipCount(Boolean(search.previews))}>{withPreviews}</span>
              </button>
              <fieldset
                className={cn(
                  segmented,
                  "max-w-full overflow-x-auto [scrollbar-width:none] sm:ml-auto",
                )}
                aria-label="Sort libraries"
              >
                {SORTS.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    aria-pressed={sort === o.value}
                    className={segment(sort === o.value)}
                    onClick={() =>
                      setSearch({ sort: o.value === "featured" ? undefined : o.value })
                    }
                  >
                    {o.label}
                  </button>
                ))}
              </fieldset>
            </div>
            <fieldset
              className="-mx-[var(--frame-x)] flex gap-2 overflow-x-auto px-[var(--frame-x)] [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
              aria-label="Filter by source and licence"
            >
              <button
                type="button"
                aria-pressed={!search.source}
                className={chip(!search.source)}
                onClick={() => setSearch({ source: undefined })}
              >
                All sources
                <span className={chipCount(!search.source)}>{libraries.length}</span>
              </button>
              {SOURCES.filter((s) => sourceCounts.get(s)).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={search.source === s}
                  className={chip(search.source === s)}
                  onClick={() => setSearch({ source: search.source === s ? undefined : s })}
                >
                  {ADAPTER_LABELS[s]}
                  <span className={chipCount(search.source === s)}>{sourceCounts.get(s)}</span>
                </button>
              ))}
              <span aria-hidden="true" className="mx-1 w-px shrink-0 self-stretch bg-line" />
              {LICENCES.map((l) => (
                <button
                  key={l.value}
                  type="button"
                  aria-pressed={search.licence === l.value}
                  className={chip(search.licence === l.value)}
                  onClick={() =>
                    setSearch({ licence: search.licence === l.value ? undefined : l.value })
                  }
                >
                  {l.label}
                </button>
              ))}
            </fieldset>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="meta-label" aria-live="polite">
              {filtered.length === libraries.length
                ? `${libraries.length} libraries`
                : `${filtered.length} of ${libraries.length} libraries`}
            </p>
            {filtering && (
              <button
                type="button"
                className="text-meta text-fg-subtle underline decoration-line-strong underline-offset-4 transition-colors hover:text-fg"
                onClick={() => {
                  setQuery("");
                  setSearch({
                    q: undefined,
                    source: undefined,
                    licence: undefined,
                    previews: undefined,
                  });
                }}
              >
                Clear filters
              </button>
            )}
          </div>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((lib) => (
              <li
                key={lib.slug}
                className="[contain-intrinsic-size:auto_180px] [content-visibility:auto]"
              >
                <LibraryCard lib={lib} />
              </li>
            ))}
          </ul>
          <ShowMore
            shown={shown.length}
            total={filtered.length}
            noun="libraries"
            onMore={pages.more}
            onAll={pages.all}
          />
          {filtered.length === 0 && (
            <p className="py-16 text-center text-sm text-fg-subtle">No libraries match.</p>
          )}
        </>
      )}
    </div>
  );
}

function LibraryCard({ lib }: { lib: LibrarySummary }) {
  return (
    <Link
      to="/libraries/$slug"
      params={{ slug: lib.slug }}
      className="flex h-full flex-col gap-4 rounded-card bg-surface p-5 shadow-tile ring-1 ring-transparent transition-[background-color,box-shadow] duration-200 hover:bg-surface-2 hover:ring-line-strong focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
    >
      <span className="flex items-center gap-3">
        <LibMark name={lib.name} logo={lib.logo} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-ui font-medium text-fg">{lib.name}</span>
          <span className="block truncate text-meta text-fg-subtle">
            {lib.adapterLabel}
            {lib.framework ? ` · ${lib.framework}` : ""}
          </span>
        </span>
        {lib.featured && (
          <span className="rounded-mini bg-accent-soft px-2 py-0.5 text-2xs font-medium text-accent-ink">
            Featured
          </span>
        )}
      </span>
      {lib.description && (
        <span className="line-clamp-2 text-sm text-fg-muted">{lib.description}</span>
      )}
      <span className="mt-auto flex flex-wrap gap-x-4 gap-y-1 text-meta text-fg-subtle">
        <span>{lib.licence}</span>
        {lib.stars ? (
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Icon name="star" size={12} />
            {compactNumber(lib.stars)}
          </span>
        ) : null}
        {lib.previewCount > 0 && (
          <span className="inline-flex items-center gap-1 text-fg-muted tabular-nums">
            <Icon name="eye" size={12} />
            {lib.previewCount} previews
          </span>
        )}
      </span>
    </Link>
  );
}
