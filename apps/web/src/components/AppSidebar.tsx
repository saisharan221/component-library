// The platform's app shell (desktop): one full-height, labelled sidebar replaces the top header on
// the catalogue pages, so they read as a tool rather than a website. Logo and search on top, the
// sections with their component types, then MCP, Submit, theme and account at the bottom. The
// landing and about pages keep the website header; phones keep the header and its drawer.
import { cn, Icon, type IconName } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import type { CatalogNavType } from "../lib/catalog.server.ts";
import { openConsentManager } from "../lib/consent.ts";
import type { LibraryFacets } from "../lib/library-filters.ts";
import { site } from "../lib/site.ts";
import { shortlist } from "../lib/store.ts";
import { AuthControls } from "./AuthControls.tsx";
import { LibraryFilters, sideRow, sideRowState, TypeList } from "./CatalogSidebar.tsx";
import {
  CountPill,
  isActiveItem,
  MAIN_NAV,
  NavLink,
  SearchPill,
  SUBMIT,
  useLocationHash,
  usePathname,
} from "./Header.tsx";
import { Logo } from "./Logo.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";

// Blog is editorial, so it sits with the secondary links at the bottom, not with the sections.
const SECTIONS = MAIN_NAV.filter((item) => item.key !== "mcp" && item.key !== "blog");
const MCP = MAIN_NAV.find((item) => item.key === "mcp");
const BLOG = MAIN_NAV.find((item) => item.key === "blog");

const FOOT: { label: string; to: "/about/methodology"; icon: IconName }[] = [
  { label: "Methodology", to: "/about/methodology", icon: "eye" },
];

export function AppSidebar({
  types,
  facets,
  clerkEnabled,
  cmsEnabled = false,
}: {
  types: readonly CatalogNavType[];
  facets: LibraryFacets;
  clerkEnabled: boolean;
  /** The Blog link only appears when a CMS is configured. */
  cmsEnabled?: boolean;
}) {
  const pathname = usePathname();
  const hash = useLocationHash();
  const ids = shortlist.use();
  const scrollRef = useRef<HTMLDivElement>(null);
  const mode =
    pathname === "/compare" || pathname.startsWith("/compare/")
      ? "compare"
      : pathname === "/components" || pathname.startsWith("/components/")
        ? "components"
        : null;

  // Keep the current type in view inside the sidebar (never scrolls the page).
  useEffect(() => {
    const box = scrollRef.current;
    const link = box?.querySelector<HTMLElement>('ul [aria-current="page"]');
    if (!box || !link) return;
    const top = link.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    if (top < box.scrollTop || top + link.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = top - box.clientHeight / 2;
    }
  }, [pathname]);

  return (
    <aside
      aria-label="App"
      className="fixed inset-y-0 left-0 z-40 flex w-[var(--sidebar-w)] flex-col border-r border-line/60 bg-bg max-lg:hidden"
    >
      <div className="flex h-14 shrink-0 items-center px-4">
        <Logo />
      </div>
      <div className="px-3 pb-3">
        <SearchPill className="flex w-full" label="Search" />
      </div>

      {/* Sections stay put; only the current section's types scroll below them. */}
      <nav aria-label="Main" className="shrink-0 px-3">
        <ul>
          {SECTIONS.map((item) => {
            const active = isActiveItem(item, pathname, hash);
            return (
              <li key={item.key}>
                <NavLink
                  item={item}
                  active={active && pathname === item.to}
                  ids={ids}
                  className={cn(sideRow, sideRowState(active))}
                >
                  <Icon name={item.icon} size={16} className="shrink-0 opacity-80" />
                  <span className="flex-1">{item.label}</span>
                  {item.key === "shortlist" && <CountPill n={ids.length} />}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      <div
        ref={scrollRef}
        className="mt-6 min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-6 [scrollbar-width:thin]"
      >
        {mode && (
          <nav aria-label={mode === "compare" ? "Compared types" : "Component types"}>
            <TypeList mode={mode} types={types} pathname={pathname} />
          </nav>
        )}
        {pathname === "/libraries" && (
          <nav aria-label="Library filters">
            <LibraryFilters facets={facets} />
          </nav>
        )}
      </div>

      <div className="shrink-0 border-t border-line/60 px-3 py-3">
        <ul>
          {MCP && (
            <li>
              <NavLink
                item={MCP}
                active={false}
                ids={ids}
                className={cn(sideRow, sideRowState(false))}
              >
                <Icon name={MCP.icon} size={16} className="shrink-0 opacity-80" />
                Connect MCP
              </NavLink>
            </li>
          )}
          {cmsEnabled && BLOG && (
            <li>
              <NavLink
                item={BLOG}
                active={false}
                ids={ids}
                className={cn(sideRow, sideRowState(false))}
              >
                <Icon name={BLOG.icon} size={16} className="shrink-0 opacity-80" />
                {BLOG.label}
              </NavLink>
            </li>
          )}
          <li>
            <NavLink
              item={SUBMIT}
              active={isActiveItem(SUBMIT, pathname, hash)}
              ids={ids}
              className={cn(sideRow, sideRowState(isActiveItem(SUBMIT, pathname, hash)))}
            >
              <Icon name={SUBMIT.icon} size={16} className="shrink-0 opacity-80" />
              Submit a library
            </NavLink>
          </li>
          {FOOT.map((f) => (
            <li key={f.to}>
              <Link
                to={f.to}
                aria-current={pathname === f.to ? "page" : undefined}
                className={cn(sideRow, sideRowState(pathname === f.to))}
              >
                <Icon name={f.icon} size={16} className="shrink-0 opacity-80" />
                {f.label}
              </Link>
            </li>
          ))}
          {site.GTM_ID && (
            <li>
              <button
                type="button"
                onClick={openConsentManager}
                className={cn(sideRow, sideRowState(false), "w-full text-left")}
              >
                <Icon name="lock" size={16} className="shrink-0 opacity-80" />
                Cookie settings
              </button>
            </li>
          )}
        </ul>
        <div className="mt-2 flex items-center gap-1 px-0.5">
          <ThemeToggle />
          {clerkEnabled && (
            <span className="ml-auto flex items-center">
              <AuthControls clerkEnabled={clerkEnabled} />
            </span>
          )}
        </div>
      </div>
    </aside>
  );
}
