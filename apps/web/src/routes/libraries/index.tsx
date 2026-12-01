import { ADAPTER_LABELS, compactNumber } from "@cc/core";
import { chip, chipCount, cn, Icon, input } from "@cc/ui";
import { createFileRoute, Link, type SearchSchemaInput } from "@tanstack/react-router";
import { useMemo } from "react";
import { LibMark } from "../../components/CompareGrid.tsx";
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

interface LibrariesSearch {
  q?: string;
  source?: Source;
  licence?: LicenceFilter;
  previews?: boolean;
}

function pick<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

export const Route = createFileRoute("/libraries/")({
  validateSearch: (search: Record<string, unknown> & SearchSchemaInput): LibrariesSearch => {
    const q = typeof search.q === "string" ? search.q.slice(0, 80) : undefined;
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

function matches(lib: LibrarySummary, q: string): boolean {
  const needle = q.toLowerCase();
  return [lib.name, lib.slug, lib.description ?? "", lib.author ?? ""].some((v) =>
    v.toLowerCase().includes(needle),
  );
}

function LibrariesIndex() {
  const { libraries, dbConfigured } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const setSearch = (patch: Partial<LibrariesSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true, resetScroll: false });

  const q = search.q?.trim() ?? "";
  const filtered = useMemo(
    () =>
      libraries.filter(
        (l) =>
          (!q || matches(l, q)) &&
          (!search.source || l.adapter === search.source) &&
          (!search.licence || l.licenceClass === search.licence) &&
          (!search.previews || l.previewCount > 0),
      ),
    [libraries, q, search.source, search.licence, search.previews],
  );
  const sourceCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of libraries) counts.set(l.adapter, (counts.get(l.adapter) ?? 0) + 1);
    return counts;
  }, [libraries]);
  const withPreviews = libraries.filter((l) => l.previewCount > 0).length;

  return (
    <div className="frame pt-14 pb-10">
      <p className="meta-label">Directory</p>
      <h1 className="mt-3 text-5xl leading-none font-medium tracking-[-0.045em] sm:text-6xl">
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
            <div className="relative max-w-md">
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
                value={search.q ?? ""}
                onChange={(e) => setSearch({ q: e.target.value || undefined })}
              />
            </div>
            <fieldset className="flex flex-wrap gap-2" aria-label="Filter by source">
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
            </fieldset>
            <fieldset className="flex flex-wrap gap-2" aria-label="Filter by licence">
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
              <button
                type="button"
                aria-pressed={Boolean(search.previews)}
                className={chip(Boolean(search.previews))}
                onClick={() => setSearch({ previews: search.previews ? undefined : true })}
              >
                <Icon name="eye" size={14} />
                Has live previews
              </button>
            </fieldset>
          </div>

          <p className="meta-label mt-8" aria-live="polite">
            {filtered.length === libraries.length
              ? `${libraries.length} libraries`
              : `${filtered.length} of ${libraries.length} libraries`}
          </p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((lib) => (
              <li key={lib.slug}>
                <Link
                  to="/libraries/$slug"
                  params={{ slug: lib.slug }}
                  className="flex h-full flex-col gap-4 rounded-card bg-surface p-5 shadow-tile transition-colors hover:bg-surface-2"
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
                      <span className="tabular-nums">{lib.previewCount} previews</span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {filtered.length === 0 && (
            <p className="py-16 text-center text-sm text-fg-subtle">No libraries match.</p>
          )}
        </>
      )}
    </div>
  );
}
