// Browse sidebar for /compare and /components (desktop only; phones keep the chip rows on each
// page). Global navigation stays in the header; this lists component types by group, with counts,
// so moving between types is one click and the page reads as a tool, not a landing page.
import { groupTypes } from "@cc/core";
import { cn } from "@cc/ui";
import { Link, Outlet } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import type { CatalogNavType } from "../lib/catalog.server.ts";
import { usePathname } from "./Header.tsx";

export type CatalogMode = "compare" | "components";

const COPY: Record<CatalogMode, { all: string; label: string }> = {
  compare: { all: "All comparisons", label: "Comparisons" },
  components: { all: "All components", label: "Component types" },
};

const row =
  "flex h-8 items-center justify-between gap-3 rounded-item px-3 text-sm transition-colors duration-150";
const rowState = (active: boolean) =>
  active ? "bg-surface-2 font-medium text-fg" : "text-fg-muted hover:bg-surface hover:text-fg";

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

export function CatalogSidebar({
  mode,
  types,
}: {
  mode: CatalogMode;
  types: readonly CatalogNavType[];
}) {
  const pathname = usePathname();
  const current = activeType(mode, pathname);
  const groups = groupTypes(sidebarTypes(mode, types));
  const listRef = useRef<HTMLDivElement>(null);

  // Keep the current type in view inside the sidebar (never scrolls the page).
  useEffect(() => {
    const list = listRef.current;
    const link = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !link) return;
    const top = link.offsetTop - list.offsetTop;
    if (top < list.scrollTop || top + link.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top - list.clientHeight / 2 + link.offsetHeight / 2;
    }
  }, [current]);

  const copy = COPY[mode];
  return (
    <nav aria-label={copy.label} className="max-lg:hidden">
      <div
        ref={listRef}
        className="sticky top-[var(--header-h)] max-h-[calc(100dvh-var(--header-h))] overflow-y-auto overscroll-contain pt-10 pr-2 pb-10 [scrollbar-width:thin]"
      >
        <Link
          to={mode === "compare" ? "/compare" : "/components"}
          // Link marks parent paths active by default; the hub is current only on itself.
          activeOptions={{ exact: true, includeSearch: false }}
          aria-current={current === null ? "page" : undefined}
          className={cn(row, rowState(current === null))}
        >
          {copy.all}
        </Link>
        {groups.map(({ group, items }) => (
          <div key={group.id} className="mt-6">
            {/* A label, not a heading: the sidebar comes before the page's h1 in the DOM. */}
            <p id={`nav-${mode}-${group.id}`} className="mb-1.5 px-3 text-meta text-fg-subtle">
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
                      className={cn(row, rowState(on))}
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
    </nav>
  );
}

/** Sidebar plus page on desktop, inside the header's frame so the sidebar lines up with the logo.
 *  Pages keep using `.frame`; in the content column it fills the column (see app.css). Below lg
 *  the wrapper adds nothing, so phones get each page exactly as before. */
export function CatalogShell({
  mode,
  types,
}: {
  mode: CatalogMode;
  types: readonly CatalogNavType[];
}) {
  if (!sidebarTypes(mode, types).length) return <Outlet />;
  return (
    <div className="lg:mx-auto lg:grid lg:w-[var(--frame-w)] lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-x-10">
      <CatalogSidebar mode={mode} types={types} />
      <div className="catalog-main min-w-0">
        <Outlet />
      </div>
    </div>
  );
}
