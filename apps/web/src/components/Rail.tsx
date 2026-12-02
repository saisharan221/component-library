// Slim icon rail for platform pages (compare, components, libraries, component detail, shortlist,
// submit). Fixed on the left from `lg`, labels as tooltips; below `lg` a compact top bar replaces
// it. Renders nothing off platform routes, so the root layout can always mount it.
import { cn, Icon, type IconName, iconButton } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { AuthControls } from "./AuthControls.tsx";
import { openCommandMenu } from "./CommandMenu.tsx";
import { isActivePath, MobileMenu, usePathname } from "./Header.tsx";
import { Logo, Mark } from "./Logo.tsx";
import { ShortlistButton } from "./ShortlistButton.tsx";

export const PLATFORM_PREFIXES = [
  "/compare",
  "/components",
  "/libraries",
  "/c",
  "/shortlist",
  "/submit",
] as const;

/** Whether a path gets the platform chrome (rail + slim header). */
export function isPlatformPath(pathname: string): boolean {
  return PLATFORM_PREFIXES.some((p) => isActivePath(pathname, p));
}

/** Width the rail takes on desktop; pad platform content by this much from `lg`. */
export const RAIL_PAD = "lg:pl-[4.5rem]";

type RailLink = { label: string; to: string; icon: IconName };

const TOP: readonly RailLink[] = [
  { label: "Home", to: "/", icon: "layers" },
  { label: "Compare", to: "/compare", icon: "expand" },
  { label: "Components", to: "/components", icon: "grid" },
  { label: "Libraries", to: "/libraries", icon: "book" },
  { label: "Shortlist", to: "/shortlist", icon: "star" },
];

const BOTTOM: readonly RailLink[] = [
  { label: "Methodology", to: "/about/methodology", icon: "eye" },
  { label: "Submit", to: "/submit", icon: "sparkle" },
];

const itemClass = (active: boolean) =>
  cn(
    "group relative flex size-11 items-center justify-center rounded-full transition-colors",
    active ? "bg-surface-2 text-fg" : "text-fg-subtle hover:bg-surface hover:text-fg",
  );

/** Tooltip to the right of a rail item (the shared [data-tip] opens above, which a rail clips). */
function Tip({ children }: { children: string }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-full z-[60] ml-3 -translate-x-1 -translate-y-1/2 rounded-item bg-surface-3 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-fg opacity-0 shadow-pop transition-[opacity,translate] duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-hover:delay-300 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
    >
      {children}
    </span>
  );
}

function RailItem({ item, pathname }: { item: RailLink; pathname: string }) {
  const active = isActivePath(pathname, item.to);
  return (
    <Link
      to={item.to}
      aria-label={item.label}
      aria-current={active ? "page" : undefined}
      className={itemClass(active)}
    >
      <Icon name={item.icon} size={19} />
      <Tip>{item.label}</Tip>
    </Link>
  );
}

export function Rail({ clerkEnabled }: { clerkEnabled: boolean }) {
  const pathname = usePathname();
  if (!isPlatformPath(pathname)) return null;
  return (
    <>
      <nav
        aria-label="App"
        className="fixed inset-y-0 left-0 z-40 hidden w-[4.5rem] flex-col items-center gap-1.5 border-r border-line/60 bg-bg pb-3.5 lg:flex"
      >
        <Link
          to="/"
          className="mb-2 flex h-[var(--header-h)] w-full items-center justify-center border-b border-line/60 transition-opacity hover:opacity-85"
          aria-label="Home"
        >
          <Mark size={24} className="text-fg" />
        </Link>
        {TOP.map((item) => (
          <RailItem key={item.to} item={item} pathname={pathname} />
        ))}
        <button
          type="button"
          aria-label="Search"
          onClick={openCommandMenu}
          className={itemClass(false)}
        >
          <Icon name="search" size={19} />
          <Tip>Search ⌘K</Tip>
        </button>
        <div className="mt-auto flex flex-col items-center gap-1.5">
          {BOTTOM.map((item) => (
            <RailItem key={item.to} item={item} pathname={pathname} />
          ))}
          {clerkEnabled && (
            <div className="mt-1 flex size-11 items-center justify-center">
              <AuthControls clerkEnabled={clerkEnabled} compact />
            </div>
          )}
        </div>
      </nav>

      {/* Compact top bar below lg. */}
      <header className="sticky top-0 z-40 border-b border-line/60 bg-bg/80 backdrop-blur-xl backdrop-saturate-150 lg:hidden">
        <div className="frame flex h-14 items-center gap-2">
          <Logo className="shrink-0" />
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={openCommandMenu}
              className={iconButton("ghost", "md")}
              aria-label="Search"
            >
              <Icon name="search" size={18} />
            </button>
            <ShortlistButton />
            <MobileMenu clerkEnabled={clerkEnabled} />
          </div>
        </div>
      </header>
    </>
  );
}
