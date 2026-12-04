// The site's navigation model: every destination, grouped the way the header menus, the mobile
// drawer and the platform sidebar all show it, so the three can never disagree.
import type { IconName } from "@cc/ui";

export type NavKey =
  | "compare"
  | "components"
  | "libraries"
  | "sites"
  | "design"
  | "tells"
  | "mcp"
  | "blog"
  | "shortlist"
  | "submit";

export interface NavItem {
  key: NavKey;
  label: string;
  to:
    | "/compare"
    | "/components"
    | "/libraries"
    | "/sites"
    | "/design"
    | "/design/tells"
    | "/"
    | "/blog"
    | "/shortlist"
    | "/submit";
  hash?: string;
  /** Active only on this exact path (the design page, whose child /design/tells has its own item). */
  exact?: boolean;
  icon: IconName;
  /** One line of context, shown in the menus and the mobile drawer. */
  hint: string;
  /** A real screen from the page, shown on its card in the Agents menu (16:10, local media). */
  image?: string;
}

const ITEMS = {
  compare: {
    key: "compare",
    label: "Compare",
    to: "/compare",
    icon: "layers",
    hint: "One component, every library",
  },
  components: {
    key: "components",
    label: "Components",
    to: "/components",
    icon: "grid",
    hint: "Browse by component type",
  },
  libraries: {
    key: "libraries",
    label: "Libraries",
    to: "/libraries",
    icon: "book",
    hint: "The full library directory",
  },
  sites: {
    key: "sites",
    label: "Sites",
    to: "/sites",
    icon: "desktop",
    hint: "Real product UI, taken apart",
  },
  design: {
    key: "design",
    label: "Design workflow",
    to: "/design",
    exact: true,
    icon: "eye",
    hint: "Your agent designs from real references",
    image: "/media/design/nav-design.webp",
  },
  tells: {
    key: "tells",
    label: "AI tells",
    to: "/design/tells",
    icon: "check",
    hint: "30 signs a UI was generated",
    image: "/media/design/nav-tells.webp",
  },
  mcp: {
    key: "mcp",
    label: "MCP server",
    to: "/",
    hash: "mcp",
    icon: "terminal",
    hint: "Connect Kesai to your agent",
  },
  blog: {
    key: "blog",
    label: "Blog",
    to: "/blog",
    icon: "list",
    hint: "Engineering & UI guides",
  },
  shortlist: {
    key: "shortlist",
    label: "Shortlist",
    to: "/shortlist",
    icon: "star",
    hint: "Components you starred",
  },
} as const satisfies Record<Exclude<NavKey, "submit">, NavItem>;

export interface NavGroup {
  key: "browse" | "agents";
  label: string;
  items: readonly NavItem[];
}

/**
 * The two halves of Kesai: the catalogue people browse, and what their coding agent uses. The
 * header shows the catalogue as plain links (they say what Kesai has) and the agent side as one
 * menu; the drawer and sidebar keep the same two groups, so all three agree.
 */
export const NAV_GROUPS: readonly NavGroup[] = [
  {
    key: "browse",
    label: "Browse",
    items: [ITEMS.compare, ITEMS.components, ITEMS.libraries, ITEMS.sites],
  },
  { key: "agents", label: "Agents", items: [ITEMS.design, ITEMS.tells, ITEMS.mcp] },
];

export const BROWSE = NAV_GROUPS[0] as NavGroup;
export const AGENTS = NAV_GROUPS[1] as NavGroup;
export const BLOG: NavItem = ITEMS.blog;
export const SHORTLIST: NavItem = ITEMS.shortlist;

/** Every destination in display order (drawer, tests). Blog only when a CMS is configured. */
export function mainNav(cmsEnabled: boolean): readonly NavItem[] {
  return [...BROWSE.items, ...AGENTS.items, ...(cmsEnabled ? [BLOG] : []), SHORTLIST];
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

export function isActiveItem(item: NavItem, pathname: string, hash: string): boolean {
  if (item.hash) return pathname === item.to && hash === item.hash;
  if (item.exact) return pathname === item.to;
  return isActivePath(pathname, item.to);
}
