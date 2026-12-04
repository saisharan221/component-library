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
  | "methodology"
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
    | "/about/methodology"
    | "/shortlist"
    | "/submit";
  hash?: string;
  /** Active only on this exact path (the design page, whose child /design/tells has its own item). */
  exact?: boolean;
  icon: IconName;
  /** One line of context, shown in the menus and the mobile drawer. */
  hint: string;
  /** A real screen from the page, previewed beside the menu's list (16:10, local media). */
  image?: string;
}

const ITEMS = {
  compare: {
    key: "compare",
    label: "Compare",
    to: "/compare",
    icon: "layers",
    hint: "One component, every library",
    image: "/media/design/nav-compare.webp",
  },
  components: {
    key: "components",
    label: "Components",
    to: "/components",
    icon: "grid",
    hint: "Browse by component type",
    image: "/media/design/nav-components.webp",
  },
  libraries: {
    key: "libraries",
    label: "Libraries",
    to: "/libraries",
    icon: "book",
    hint: "The full library directory",
    image: "/media/design/nav-libraries.webp",
  },
  sites: {
    key: "sites",
    label: "Sites",
    to: "/sites",
    icon: "desktop",
    hint: "Real product UI, taken apart",
    image: "/media/design/nav-sites.webp",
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
    image: "/media/design/nav-mcp.webp",
  },
  blog: {
    key: "blog",
    label: "Blog",
    to: "/blog",
    icon: "list",
    hint: "Engineering & UI guides",
  },
  methodology: {
    key: "methodology",
    label: "Methodology",
    to: "/about/methodology",
    icon: "flask",
    hint: "How previews are built and measured",
  },
  submit: {
    key: "submit",
    label: "Submit a library",
    to: "/submit",
    icon: "arrowUpRight",
    hint: "Add, claim or opt out a library",
  },
  shortlist: {
    key: "shortlist",
    label: "Shortlist",
    to: "/shortlist",
    icon: "star",
    hint: "Components you starred",
  },
} as const satisfies Record<NavKey, NavItem>;

export interface NavGroup {
  key: "browse" | "agents" | "resources";
  label: string;
  items: readonly NavItem[];
}

/**
 * Kesai's three areas: the catalogue people browse, what their coding agent uses, and reading.
 * The header shows each as one menu (the pages as a list, a real screen of the hovered one beside
 * it), the drawer and sidebar keep the same groups, so all three agree.
 */
export const NAV_GROUPS: readonly NavGroup[] = [
  {
    key: "browse",
    label: "Browse",
    items: [ITEMS.compare, ITEMS.components, ITEMS.libraries, ITEMS.sites],
  },
  { key: "agents", label: "Agents", items: [ITEMS.design, ITEMS.tells, ITEMS.mcp] },
  // Reading: the blog, how Kesai works, and every content hub added later (guides, comparisons).
  // A new hub is one item here; the header menu, the drawer and the sidebar all pick it up.
  {
    key: "resources",
    label: "Resources",
    items: [ITEMS.blog, ITEMS.methodology],
  },
];

export const BROWSE = NAV_GROUPS[0] as NavGroup;
export const AGENTS = NAV_GROUPS[1] as NavGroup;
export const RESOURCES = NAV_GROUPS[2] as NavGroup;
export const BLOG: NavItem = ITEMS.blog;
export const SHORTLIST: NavItem = ITEMS.shortlist;

/** A group's items for this deployment: the Blog only exists when a CMS is configured. */
export function groupItems(group: NavGroup, cmsEnabled: boolean): readonly NavItem[] {
  return cmsEnabled ? group.items : group.items.filter((item) => item.key !== "blog");
}

/** Every destination in display order. */
export function mainNav(cmsEnabled: boolean): readonly NavItem[] {
  return [...NAV_GROUPS.flatMap((g) => groupItems(g, cmsEnabled)), SHORTLIST];
}

export const SUBMIT: NavItem = ITEMS.submit;

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function isActiveItem(item: NavItem, pathname: string, hash: string): boolean {
  if (item.hash) return pathname === item.to && hash === item.hash;
  if (item.exact) return pathname === item.to;
  return isActivePath(pathname, item.to);
}
