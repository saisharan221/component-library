// Component types for the app sidebar: under Compare (types with a compare page, counting
// libraries) and under Components (types with live previews, counting previews).
import { ADAPTER_LABELS, groupTypes } from "@cc/core";
import { cn } from "@cc/ui";
import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { CatalogNavType } from "../lib/catalog.server.ts";
import { LIBRARY_LICENCES, LIBRARY_SOURCES, type LibraryFacets } from "../lib/library-filters.ts";

export type CatalogMode = "compare" | "components";

/** The types a mode lists, with the count it shows: libraries compared, or live previews. */
export function sidebarTypes(mode: CatalogMode, types: readonly CatalogNavType[]) {
  return types
    .filter((t) => (mode === "compare" ? t.compareCount > 0 : t.previewCount > 0))
    .map((t) => ({
      type: t.type,
      label: t.label,
      count: mode === "compare" ? t.compareCount : t.previewCount,
    }));
}

/** The type a path points at (`/compare/date-picker` → `date-picker`), or null on the hub. */
export function activeType(mode: CatalogMode, pathname: string): string | null {
  const rest = pathname.slice(`/${mode}/`.length);
  if (!pathname.startsWith(`/${mode}/`) || !rest) return null;
  try {
    return decodeURIComponent(rest.split("/")[0] ?? "") || null;
  } catch {
    return null;
  }
}

export const sideRow =
  "flex h-8 w-full items-center gap-2.5 rounded-item px-2.5 text-sm transition-colors duration-150";
export const sideRowState = (active: boolean) =>
  active ? "bg-surface-2 font-medium text-fg" : "text-fg-muted hover:bg-surface hover:text-fg";

/** Grouped type links for one section; the current type is marked. */
export function TypeList({
  mode,
  types,
  pathname,
}: {
  mode: CatalogMode;
  types: readonly CatalogNavType[];
  pathname: string;
}) {
  const current = activeType(mode, pathname);
  const groups = groupTypes(sidebarTypes(mode, types));
  if (!groups.length) return null;
  return (
    <div>
      {groups.map(({ group, items }) => (
        <div key={group.id} className="mt-5 first:mt-1">
          {/* A label, not a heading: the sidebar comes before the page's h1 in the DOM. */}
          <p
            id={`nav-${mode}-${group.id}`}
            className="mb-1 px-2.5 text-2xs font-medium text-fg-subtle"
          >
            {group.label}
          </p>
          <ul aria-labelledby={`nav-${mode}-${group.id}`}>
            {items.map((t) => {
              const on = t.type === current;
              return (
                <li key={t.type}>
                  <Link
                    to={mode === "compare" ? "/compare/$type" : "/components/$type"}
                    params={{ type: t.type }}
                    aria-current={on ? "page" : undefined}
                    className={cn(sideRow, "h-7 justify-between text-meta", sideRowState(on))}
                  >
                    <span className="truncate">{t.label}</span>
                    {mode === "components" && (
                      <span
                        className={cn(
                          "font-mono text-2xs tabular-nums",
                          on ? "text-fg-muted" : "text-fg-subtle",
                        )}
                      >
                        {t.count}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** One filter row: a link that sets (or clears) a directory search param. */
function FilterRow({
  on,
  label,
  count,
  search,
}: {
  on: boolean;
  label: string;
  count?: number;
  search: Record<string, string | boolean | undefined>;
}) {
  return (
    <li>
      <Link
        to="/libraries"
        search={(prev: Record<string, unknown>) => ({ ...prev, ...search })}
        replace
        resetScroll={false}
        aria-current={on ? "true" : undefined}
        className={cn(sideRow, "h-7 justify-between text-meta", sideRowState(on))}
      >
        <span className="truncate">{label}</span>
        {count !== undefined && (
          <span
            className={cn(
              "font-mono text-2xs tabular-nums",
              on ? "text-fg-muted" : "text-fg-subtle",
            )}
          >
            {count}
          </span>
        )}
      </Link>
    </li>
  );
}

function FilterGroup({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="mt-5 first:mt-1">
      <p id={id} className="mb-1 px-2.5 text-2xs font-medium text-fg-subtle">
        {label}
      </p>
      <ul aria-labelledby={id}>{children}</ul>
    </div>
  );
}

/** The directory's filters as labelled lists (desktop). Same URL params as the page's chips. */
export function LibraryFilters({ facets }: { facets: LibraryFacets }) {
  const search = useRouterState({ select: (s) => s.location.search }) as {
    source?: string;
    licence?: string;
    previews?: boolean;
  };
  if (!facets.total) return null;
  const sources = LIBRARY_SOURCES.filter((s) => facets.sources[s]);
  const licences = LIBRARY_LICENCES.filter((l) => facets.licences[l.value]);
  return (
    <div>
      <FilterGroup id="lib-show" label="Show">
        <FilterRow
          on={!search.previews}
          label="All libraries"
          count={facets.total}
          search={{ previews: undefined }}
        />
        <FilterRow
          on={Boolean(search.previews)}
          label="Live previews"
          count={facets.withPreviews}
          search={{ previews: true }}
        />
      </FilterGroup>
      <FilterGroup id="lib-source" label="Source">
        <FilterRow on={!search.source} label="Any source" search={{ source: undefined }} />
        {sources.map((s) => (
          <FilterRow
            key={s}
            on={search.source === s}
            label={ADAPTER_LABELS[s]}
            count={facets.sources[s]}
            search={{ source: search.source === s ? undefined : s }}
          />
        ))}
      </FilterGroup>
      <FilterGroup id="lib-licence" label="Licence">
        <FilterRow on={!search.licence} label="Any licence" search={{ licence: undefined }} />
        {licences.map((l) => (
          <FilterRow
            key={l.value}
            on={search.licence === l.value}
            label={l.label}
            count={facets.licences[l.value]}
            search={{ licence: search.licence === l.value ? undefined : l.value }}
          />
        ))}
      </FilterGroup>
    </div>
  );
}
