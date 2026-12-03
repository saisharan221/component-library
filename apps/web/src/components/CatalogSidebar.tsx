// Component types for the app sidebar: under Compare (types with a compare page, counting
// libraries) and under Components (types with live previews, counting previews).
import { groupTypes } from "@cc/core";
import { cn } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import type { CatalogNavType } from "../lib/catalog.server.ts";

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
                    <span
                      className={cn(
                        "font-mono text-2xs tabular-nums",
                        on ? "text-fg-muted" : "text-fg-subtle",
                      )}
                    >
                      {t.count}
                    </span>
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
