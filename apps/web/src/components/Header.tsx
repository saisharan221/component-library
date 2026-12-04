// One header for every page (landing, about, and the platform pages alike), so moving from `/` to
// `/compare` to `/libraries` never changes the chrome: logo + labelled nav on the left, search,
// Submit, theme and account on the right, and a full-width drawer below `lg`. A 2px progress bar
// pinned to the top of the viewport acknowledges every route transition.
import { cn, Icon, iconButton, kbd } from "@cc/ui";
import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  isActiveItem,
  isActivePath,
  NAV_GROUPS,
  type NavItem,
  SHORTLIST,
  SUBMIT,
} from "../lib/nav.ts";
import { shortlist, shortlistSearch } from "../lib/store.ts";
import { AuthControls } from "./AuthControls.tsx";
import { openCommandMenu } from "./CommandMenu.tsx";
import { Logo } from "./Logo.tsx";
import {
  AgentsGroup,
  barItem,
  barItemState,
  loadLatestPosts,
  NavMenus,
  NavRow,
  ResourcesGroup,
} from "./NavMenus.tsx";
import { ShortlistButton } from "./ShortlistButton.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";

export {
  AGENTS,
  BLOG,
  BROWSE,
  isActiveItem,
  isActivePath,
  mainNav,
  NAV_GROUPS,
  type NavGroup,
  type NavItem,
  SHORTLIST,
  SUBMIT,
} from "../lib/nav.ts";

export function usePathname(): string {
  return useRouterState({ select: (s) => s.location.pathname });
}

export function useLocationHash(): string {
  return useRouterState({ select: (s) => s.location.hash });
}

/** Link props for a nav item: the shortlist carries its ids so the page is shareable. */
export function NavLink({
  item,
  active,
  ids,
  className,
  onClick,
  children,
}: {
  item: NavItem;
  active: boolean;
  ids: readonly string[];
  className: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <Link
      to={item.to}
      hash={item.hash}
      // The router marks links current on its own prefix match; match it to isActiveItem so the
      // design page is not also "current" on /design/tells, nor home on /#mcp.
      activeOptions={{ exact: Boolean(item.exact || item.hash), includeHash: Boolean(item.hash) }}
      search={item.key === "shortlist" ? shortlistSearch(ids) : undefined}
      aria-current={active ? "page" : undefined}
      className={className}
      onClick={onClick}
    >
      {children}
    </Link>
  );
}

export function CountPill({ n, className }: { n: number; className?: string }) {
  if (n <= 0) return null;
  return (
    <span
      className={cn(
        "inline-flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-accent px-1.5 font-mono text-2xs leading-none font-medium text-accent-fg tabular-nums",
        className,
      )}
    >
      <span className="sr-only">(</span>
      {n}
      <span className="sr-only"> items)</span>
    </span>
  );
}

/** Search field look-alike that opens ⌘K. */
export function SearchPill({
  className,
  label = "Search components & libraries",
}: {
  className?: string;
  /** Placeholder text; the sidebar uses a short one so it never truncates. */
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={openCommandMenu}
      aria-label="Search components and libraries (⌘K)"
      aria-keyshortcuts="Meta+K Control+K"
      className={cn(
        "group h-9 items-center gap-2.5 rounded-full border border-line/60 bg-surface pr-1.5 pl-3.5 text-sm text-fg-subtle transition-colors hover:border-line-strong hover:bg-surface-2 hover:text-fg-muted",
        className,
      )}
    >
      <Icon name="search" size={15} className="shrink-0" />
      <span className="truncate">{label}</span>
      <span className="ml-auto flex shrink-0 gap-0.5" aria-hidden="true">
        <kbd className={kbd}>⌘</kbd>
        <kbd className={kbd}>K</kbd>
      </span>
    </button>
  );
}

/**
 * 2px bar pinned to the top of the viewport while the router loads the next page. It waits a
 * beat before showing (instant navigations never flash it), trickles towards 85%, then completes
 * and fades once the route settles.
 */
type Phase = "idle" | "start" | "loading" | "done";

export function RouteProgress() {
  const loading = useRouterState({ select: (s) => s.isLoading });
  const [phase, setPhase] = useState<Phase>("idle");

  useEffect(() => {
    if (loading) {
      let frame = 0;
      const timer = setTimeout(() => {
        setPhase("start");
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => setPhase("loading"));
        });
      }, 120);
      return () => {
        clearTimeout(timer);
        cancelAnimationFrame(frame);
      };
    }
    setPhase((p) => (p === "idle" ? p : "done"));
    const timer = setTimeout(() => setPhase("idle"), 520);
    return () => clearTimeout(timer);
  }, [loading]);

  const scale = phase === "loading" ? 0.85 : phase === "done" ? 1 : 0;
  const transition =
    phase === "loading"
      ? "transform 8s cubic-bezier(0.08, 0.75, 0.2, 1)"
      : phase === "done"
        ? "transform 180ms ease-out, opacity 260ms ease 200ms"
        : "none";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5 overflow-hidden"
    >
      <div
        className="h-full w-full origin-left bg-accent shadow-[0_0_8px_var(--accent)]"
        // "done" completes the bar first, then fades it out via the delayed opacity transition.
        style={{
          transform: `scaleX(${scale})`,
          opacity: phase === "start" || phase === "loading" ? 1 : 0,
          transition,
        }}
      />
    </div>
  );
}

/** Full-width drawer below `lg`. Closes on navigation, Escape and outside click. */
export function MobileMenu({
  clerkEnabled,
  cmsEnabled = false,
  className,
}: {
  clerkEnabled: boolean;
  cmsEnabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const hash = useLocationHash();
  const ids = shortlist.use();
  const root = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);

  // Close whenever the route changes.
  useEffect(() => {
    if (pathname || hash) setOpen(false);
  }, [pathname, hash]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onResize = () => {
      if (window.matchMedia("(min-width: 64rem)").matches) setOpen(false);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", onResize);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  const more: NavItem[] = [SHORTLIST, SUBMIT];

  return (
    <div ref={root} className={className}>
      <button
        type="button"
        className={iconButton("ghost", "md")}
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => {
          if (!open && cmsEnabled) loadLatestPosts();
          setOpen((v) => !v);
        }}
      >
        <Icon name={open ? "x" : "menu"} size={18} />
      </button>
      {open && (
        // The header's backdrop-filter makes it the containing block for fixed children, so the
        // drawer takes an explicit height rather than `bottom-0`.
        <div
          id="mobile-menu"
          className="fixed inset-x-0 top-14 z-[60] h-[calc(100dvh-3.5rem)] overflow-y-auto overscroll-contain border-t border-line/60 bg-bg animate-[fade-in_0.15s_ease]"
        >
          <nav aria-label="Mobile" className="frame flex flex-col gap-6 py-5">
            {NAV_GROUPS.map((group) => (
              <section key={group.key} aria-labelledby={`drawer-${group.key}`}>
                <h2
                  id={`drawer-${group.key}`}
                  className="px-3 pb-1.5 text-sm font-medium text-fg-muted"
                >
                  {group.label}
                </h2>
                {group.key === "agents" ? (
                  <AgentsGroup
                    isActive={(item) => isActiveItem(item, pathname, hash)}
                    onPick={close}
                  />
                ) : group.key === "resources" ? (
                  <ResourcesGroup
                    cmsEnabled={cmsEnabled}
                    isActive={(item) => isActiveItem(item, pathname, hash)}
                    onPick={close}
                  />
                ) : (
                  <ul>
                    {group.items.map((item) => (
                      <li key={item.key}>
                        <NavRow
                          item={item}
                          active={isActiveItem(item, pathname, hash)}
                          onClick={close}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}

            <ul className="border-t border-line/60 pt-4">
              {more.map((item) => {
                const active = isActiveItem(item, pathname, hash);
                return (
                  <li key={item.key}>
                    <NavLink
                      item={item}
                      active={active}
                      ids={ids}
                      onClick={close}
                      className={cn(
                        "flex h-11 items-center gap-3 rounded-item px-3 text-sm font-medium transition-colors",
                        active
                          ? "bg-surface-2 text-fg"
                          : "text-fg-muted hover:bg-surface-2 hover:text-fg",
                      )}
                    >
                      <Icon name={item.icon} size={16} className="shrink-0 text-fg-subtle" />
                      <span className="flex-1">{item.label}</span>
                      {item.key === "shortlist" && <CountPill n={ids.length} />}
                    </NavLink>
                  </li>
                );
              })}
            </ul>

            <div className="flex items-center justify-between gap-2 border-t border-line/60 pt-4 pl-3 text-sm text-fg-muted">
              Theme
              <ThemeToggle />
            </div>
            {clerkEnabled && (
              <div className="-mt-4 flex items-center justify-between gap-2 pl-3 text-sm text-fg-muted">
                Account
                <AuthControls clerkEnabled={clerkEnabled} />
              </div>
            )}
          </nav>
        </div>
      )}
    </div>
  );
}

export function Header({
  clerkEnabled,
  cmsEnabled = false,
  className,
}: {
  clerkEnabled: boolean;
  cmsEnabled?: boolean;
  className?: string;
}) {
  const pathname = usePathname();
  const submitActive = isActivePath(pathname, SUBMIT.to);
  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b border-line/60 bg-bg/80 backdrop-blur-xl backdrop-saturate-150",
        className,
      )}
    >
      <div className="frame flex h-14 items-center gap-3 lg:h-[var(--header-h)] lg:gap-5">
        <Logo className="shrink-0" />

        <NavMenus cmsEnabled={cmsEnabled} />

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
          <SearchPill className="hidden w-44 xl:flex" label="Search" />
          <button
            type="button"
            onClick={openCommandMenu}
            className={iconButton("ghost", "md", "xl:hidden")}
            aria-label="Search (⌘K)"
            aria-keyshortcuts="Meta+K Control+K"
          >
            <Icon name="search" size={18} />
          </button>
          {/* Three groups, quiet to strong: the personal tools (shortlist, theme) as one icon
              pair, Submit as a text link for library authors, then the account actions with
              Sign up as the bar's single filled button. Same height and pill shape throughout. */}
          <span className="flex items-center gap-0.5">
            <ShortlistButton />
            <span className="max-lg:hidden">
              <ThemeToggle />
            </span>
          </span>
          <Link
            to={SUBMIT.to}
            aria-current={submitActive ? "page" : undefined}
            data-tip="Add, claim or opt out a library"
            className={cn(barItem, barItemState(submitActive), "ml-1 max-lg:hidden")}
          >
            Submit
          </Link>
          {clerkEnabled && (
            <span className="ml-1 flex items-center max-lg:hidden">
              {/* Below xl the bar can't fit both; Sign in's dialog offers sign-up. */}
              <span className="flex xl:hidden">
                <AuthControls clerkEnabled={clerkEnabled} compact />
              </span>
              <span className="flex max-xl:hidden">
                <AuthControls clerkEnabled={clerkEnabled} />
              </span>
            </span>
          )}
          <MobileMenu clerkEnabled={clerkEnabled} cmsEnabled={cmsEnabled} className="lg:hidden" />
        </div>
      </div>
    </header>
  );
}
