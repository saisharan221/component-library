// One header for every page (landing, about, and the platform pages alike), so moving from `/` to
// `/compare` to `/libraries` never changes the chrome: logo + labelled nav on the left, search,
// Submit, theme and account on the right, and a full-width drawer below `lg`. A 2px progress bar
// pinned to the top of the viewport acknowledges every route transition.
import { cn, Icon, type IconName, iconButton, kbd } from "@cc/ui";
import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { shortlist, shortlistSearch } from "../lib/store.ts";
import { AuthControls } from "./AuthControls.tsx";
import { openCommandMenu } from "./CommandMenu.tsx";
import { Logo } from "./Logo.tsx";
import { ShortlistButton } from "./ShortlistButton.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";

type NavKey =
  | "compare"
  | "components"
  | "libraries"
  | "sites"
  | "design"
  | "mcp"
  | "blog"
  | "shortlist"
  | "submit";

interface NavItem {
  key: NavKey;
  label: string;
  to:
    | "/compare"
    | "/components"
    | "/libraries"
    | "/sites"
    | "/design"
    | "/"
    | "/blog"
    | "/shortlist"
    | "/submit";
  hash?: string;
  icon: IconName;
  /** One line of context, shown in the mobile drawer. */
  hint: string;
}

/** Primary navigation, in display order. */
export const MAIN_NAV: readonly NavItem[] = [
  {
    key: "compare",
    label: "Compare",
    to: "/compare",
    icon: "layers",
    hint: "One component, every library",
  },
  {
    key: "components",
    label: "Components",
    to: "/components",
    icon: "grid",
    hint: "Browse by component type",
  },
  {
    key: "libraries",
    label: "Libraries",
    to: "/libraries",
    icon: "book",
    hint: "The full library directory",
  },
  {
    key: "sites",
    label: "Sites",
    to: "/sites",
    icon: "desktop",
    hint: "Real product UI, taken apart",
  },
  {
    key: "design",
    label: "Design",
    to: "/design",
    icon: "eye",
    hint: "A design workflow for your agent",
  },
  {
    key: "mcp",
    label: "MCP",
    to: "/",
    hash: "mcp",
    icon: "terminal",
    hint: "Connect Kesai to your AI agent",
  },
  {
    key: "blog",
    label: "Blog",
    to: "/blog",
    icon: "list",
    hint: "Engineering & UI guides",
  },
  {
    key: "shortlist",
    label: "Shortlist",
    to: "/shortlist",
    icon: "star",
    hint: "Components you starred",
  },
];

/** Main nav for this deployment: the Blog link only appears when a CMS is configured. */
export function mainNav(cmsEnabled: boolean): readonly NavItem[] {
  return cmsEnabled ? MAIN_NAV : MAIN_NAV.filter((item) => item.key !== "blog");
}

export const SUBMIT: NavItem = {
  key: "submit",
  label: "Submit",
  to: "/submit",
  icon: "arrowUpRight",
  hint: "Add, claim or opt out a library",
};

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function usePathname(): string {
  return useRouterState({ select: (s) => s.location.pathname });
}

export function useLocationHash(): string {
  return useRouterState({ select: (s) => s.location.hash });
}

export function isActiveItem(item: NavItem, pathname: string, hash: string): boolean {
  if (item.hash) return pathname === item.to && hash === item.hash;
  return isActivePath(pathname, item.to);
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
    if (pathname) setOpen(false);
  }, [pathname]);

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

  return (
    <div ref={root} className={className}>
      <button
        type="button"
        className={iconButton("ghost", "md")}
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => setOpen((v) => !v)}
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
          <div className="frame flex flex-col gap-6 py-5">
            <button
              type="button"
              onClick={() => {
                close();
                openCommandMenu();
              }}
              className="flex h-11 w-full items-center gap-3 rounded-full border border-line/60 bg-surface px-4 text-sm text-fg-subtle transition-colors hover:bg-surface-2"
            >
              <Icon name="search" size={16} />
              Search components &amp; libraries
            </button>

            <nav aria-label="Mobile" className="flex flex-col gap-0.5">
              {[...mainNav(cmsEnabled), SUBMIT].map((item) => {
                const active = isActiveItem(item, pathname, hash);
                return (
                  <NavLink
                    key={item.key}
                    item={item}
                    active={active}
                    ids={ids}
                    onClick={close}
                    className={cn(
                      "flex items-center gap-3.5 rounded-tile px-3 py-2.5 transition-colors",
                      active
                        ? "bg-surface text-fg"
                        : "text-fg-muted hover:bg-surface hover:text-fg",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-item",
                        active ? "bg-surface-2 text-fg" : "bg-surface text-fg-muted",
                      )}
                    >
                      <Icon name={item.icon} size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-ui font-medium text-fg">
                        {item.label}
                        {item.key === "shortlist" && <CountPill n={ids.length} />}
                      </span>
                      <span className="block truncate text-xs text-fg-subtle">{item.hint}</span>
                    </span>
                    <Icon name="chevronRight" size={16} className="shrink-0 text-fg-subtle" />
                  </NavLink>
                );
              })}
            </nav>

            <div className="flex flex-col gap-2 border-t border-line/60 pt-5">
              <Link
                to="/about/methodology"
                onClick={close}
                className="rounded-item px-3 py-2 text-sm text-fg-muted transition-colors hover:text-fg"
              >
                Methodology
              </Link>
              <div className="flex items-center justify-between rounded-item bg-surface py-1 pr-1 pl-3 text-sm text-fg-muted">
                Theme
                <ThemeToggle />
              </div>
              {clerkEnabled && (
                <div className="flex items-center justify-between gap-2 px-3 py-1 text-sm text-fg-muted">
                  Account
                  <AuthControls clerkEnabled={clerkEnabled} />
                </div>
              )}
            </div>
          </div>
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
  const hash = useLocationHash();
  const ids = shortlist.use();
  const submitActive = isActivePath(pathname, SUBMIT.to);
  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b border-line/60 bg-bg/80 backdrop-blur-xl backdrop-saturate-150",
        className,
      )}
    >
      <div className="frame flex h-14 items-center gap-3 lg:h-[var(--header-h)] lg:gap-6">
        <Logo className="shrink-0" />

        <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Main">
          {mainNav(cmsEnabled).map((item) => {
            const active = isActiveItem(item, pathname, hash);
            return (
              <NavLink
                key={item.key}
                item={item}
                active={active}
                ids={ids}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium whitespace-nowrap transition-colors",
                  active ? "bg-surface text-fg" : "text-fg-muted hover:bg-surface/60 hover:text-fg",
                )}
              >
                {item.label}
                {item.key === "shortlist" && <CountPill n={ids.length} />}
              </NavLink>
            );
          })}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
          <SearchPill className="hidden w-80 xl:flex" />
          <button
            type="button"
            onClick={openCommandMenu}
            className={iconButton("ghost", "md", "xl:hidden")}
            aria-label="Search (⌘K)"
            aria-keyshortcuts="Meta+K Control+K"
          >
            <Icon name="search" size={18} />
          </button>
          <span className="lg:hidden">
            <ShortlistButton />
          </span>
          <Link
            to={SUBMIT.to}
            aria-current={submitActive ? "page" : undefined}
            className={cn(
              "hidden h-9 items-center rounded-full px-3 text-sm font-medium transition-colors lg:inline-flex",
              submitActive ? "bg-surface text-fg" : "text-fg-muted hover:text-fg",
            )}
          >
            Submit
          </Link>
          <span className="max-lg:hidden">
            <ThemeToggle />
          </span>
          {clerkEnabled && (
            <span className="flex items-center max-lg:hidden">
              <AuthControls clerkEnabled={clerkEnabled} />
            </span>
          )}
          <MobileMenu clerkEnabled={clerkEnabled} cmsEnabled={cmsEnabled} className="lg:hidden" />
        </div>
      </div>
    </header>
  );
}
