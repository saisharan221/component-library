// Site header. `chrome="site"` (landing, about) shows the full nav; `chrome="platform"` pairs with
// <Rail />: on desktop the rail carries navigation, so the header keeps a centred search and the
// account controls; below `lg` the rail's compact top bar takes over and this header hides.
import { button, cn, Icon, iconButton, kbd, menuItem } from "@cc/ui";
import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AuthControls } from "./AuthControls.tsx";
import { openCommandMenu } from "./CommandMenu.tsx";
import { Logo } from "./Logo.tsx";
import { ShortlistButton } from "./ShortlistButton.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";

export type Chrome = "site" | "platform";

export const MAIN_NAV = [
  { label: "Compare", to: "/compare" },
  { label: "Components", to: "/components" },
  { label: "Libraries", to: "/libraries" },
  { label: "Shortlist", to: "/shortlist" },
  { label: "Submit", to: "/submit" },
] as const;

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function usePathname(): string {
  return useRouterState({ select: (s) => s.location.pathname });
}

/** Large search pill (desktop). */
function SearchPill({ className, label }: { className?: string; label: string }) {
  return (
    <button
      type="button"
      onClick={openCommandMenu}
      aria-label="Search (⌘K)"
      className={cn(
        "items-center gap-3 rounded-full border border-line/60 bg-surface px-4 text-sm text-fg-subtle transition-colors hover:border-line-strong hover:bg-surface-2 hover:text-fg-muted",
        className,
      )}
    >
      <Icon name="search" size={16} />
      <span>{label}</span>
      <span className="ml-auto flex gap-1">
        <kbd className={kbd}>⌘</kbd>
        <kbd className={kbd}>K</kbd>
      </span>
    </button>
  );
}

/** Menu button + dropdown drawer for small screens. Closes on navigation, Escape and outside click. */
export function MobileMenu({
  clerkEnabled,
  className,
}: {
  clerkEnabled: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const root = useRef<HTMLDivElement>(null);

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
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div ref={root} className={cn("relative", className)}>
      <button
        type="button"
        className={iconButton("ghost", "md")}
        aria-label={open ? "Close menu" : "Menu"}
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name={open ? "x" : "menu"} size={18} />
      </button>
      {open && (
        <div
          id="mobile-menu"
          className="absolute top-12 right-0 z-[60] w-60 animate-[pop-in_0.2s_var(--ease-out)] rounded-tile bg-bg-raised p-2 shadow-pop"
        >
          <nav aria-label="Mobile">
            <Link to="/" className={menuItem} activeOptions={{ exact: true }}>
              <Icon name="layers" size={16} />
              Home
            </Link>
            {MAIN_NAV.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                className={menuItem}
                activeProps={{ className: "bg-surface-2 text-fg", "aria-current": "page" }}
              >
                {n.label}
              </Link>
            ))}
            <Link to="/about/methodology" className={menuItem}>
              Methodology
            </Link>
          </nav>
          <div className="mt-2 flex items-center justify-between rounded-item bg-surface py-1 pr-1 pl-3 text-sm text-fg-muted">
            Theme
            <ThemeToggle />
          </div>
          {clerkEnabled && (
            <div className="mt-2 flex items-center justify-end gap-2 px-1">
              <AuthControls clerkEnabled={clerkEnabled} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function Header({
  chrome = "site",
  clerkEnabled,
}: {
  chrome?: Chrome;
  clerkEnabled: boolean;
}) {
  const pathname = usePathname();
  const platform = chrome === "platform";
  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b border-line/60 bg-bg/80 backdrop-blur-xl backdrop-saturate-150",
        platform && "max-lg:hidden lg:pl-[4.5rem]",
      )}
    >
      <div className="frame relative flex h-[var(--header-h)] items-center gap-3 sm:gap-8">
        <Logo className={cn("shrink-0", platform && "lg:hidden")} />
        {!platform && (
          <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Main">
            {MAIN_NAV.map((n) => {
              const active = isActivePath(pathname, n.to);
              return (
                <Link
                  key={n.to}
                  to={n.to}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "rounded-full px-3.5 py-2 text-sm font-medium transition-colors",
                    active ? "bg-surface text-fg" : "text-fg-muted hover:text-fg",
                  )}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>
        )}
        {platform && (
          <SearchPill
            label="Search components and libraries"
            className="absolute left-1/2 hidden h-11 w-[min(30rem,40vw)] -translate-x-1/2 lg:flex"
          />
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          {!platform && <SearchPill label="Search" className="hidden h-10 w-52 xl:flex" />}
          <button
            type="button"
            onClick={openCommandMenu}
            className={iconButton("ghost", "md", platform ? "lg:hidden" : "xl:hidden")}
            aria-label="Search"
          >
            <Icon name="search" size={18} />
          </button>
          <ShortlistButton />
          <span className="max-sm:hidden">
            <ThemeToggle />
          </span>
          {!platform && (
            <Link to="/compare" className={button("secondary", "md", "max-xl:hidden")}>
              Start comparing
            </Link>
          )}
          <span className="max-lg:hidden">
            <AuthControls clerkEnabled={clerkEnabled} />
          </span>
          <MobileMenu clerkEnabled={clerkEnabled} className="lg:hidden" />
        </div>
      </div>
    </header>
  );
}
