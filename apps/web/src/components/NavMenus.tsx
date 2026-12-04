// The header's main nav: three menus, one per area of Kesai. Browse holds the catalogue (Compare,
// Components, Libraries, Sites), Agents the design workflow, the tells catalogue and the MCP server,
// Resources the blog, the methodology and every content hub added later. Each menu lists its pages
// first, in a left column, and shows a real screen of the hovered or focused page beside the list,
// smaller than the list, so the visual helps people choose without crowding the navigation.
// Menus open on click, ↓ or hover (after a short intent delay, so a pointer passing by opens
// nothing); once one is open, moving to another switches at once. They close on Escape, outside
// click, tabbing away and navigation.
import { cn, Icon } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { fetchLatestPosts, type LatestPost } from "../lib/blog.functions.ts";
import { blogImageSrcSet, blogImageUrl } from "../lib/blog.ts";
import {
  AGENTS,
  BROWSE,
  groupItems,
  isActiveItem,
  type NavGroup,
  type NavItem,
  RESOURCES,
} from "../lib/nav.ts";
import { shortlist } from "../lib/store.ts";
import { NavLink, useLocationHash, usePathname } from "./Header.tsx";
import { ClientMark } from "./landing/ClientMark.tsx";

/** Hover must rest this long before a closed menu opens, so a pointer passing by opens nothing. */
const OPEN_DELAY = 90;
/** Leaving the trigger for the panel crosses a small gap; this keeps the panel open across it. */
const CLOSE_DELAY = 180;

/** Pill shared by every item in the bar (menu triggers and links), so it reads as one row. */
export const barItem =
  "inline-flex h-9 items-center gap-1 rounded-full px-3 text-sm font-medium whitespace-nowrap transition-colors";
export const barItemState = (active: boolean) =>
  active ? "bg-surface text-fg" : "text-fg-muted hover:bg-surface/60 hover:text-fg";

/* Latest posts: fetched once per page load, the first time anything shows intent (idle after
   load on desktop, a hover or focus on Resources, opening the drawer), then shared. */
let postsRequest: Promise<LatestPost[]> | null = null;
const postsListeners = new Set<(posts: LatestPost[]) => void>();
let postsCache: LatestPost[] | null = null;

export function loadLatestPosts(): void {
  if (postsRequest) return;
  postsRequest = fetchLatestPosts()
    .catch(() => [] as LatestPost[])
    .then((posts) => {
      postsCache = posts;
      for (const fn of postsListeners) fn(posts);
      return posts;
    });
}

/** The latest posts, or null while they load. Nothing loads when the blog is off. */
export function useLatestPosts(enabled: boolean): LatestPost[] | null {
  const [posts, setPosts] = useState<LatestPost[] | null>(postsCache);
  useEffect(() => {
    if (!enabled) return;
    postsListeners.add(setPosts);
    if (postsCache) setPosts(postsCache);
    return () => {
      postsListeners.delete(setPosts);
    };
  }, [enabled]);
  return enabled ? posts : [];
}

/** One page with its context line: the drawer's rows and the plain rows in each menu. */
export function NavRow({
  item,
  active,
  onClick,
  className,
  trailing,
}: {
  item: NavItem;
  active: boolean;
  onClick?: () => void;
  className?: string;
  trailing?: ReactNode;
}) {
  const ids = shortlist.use();
  return (
    <NavLink
      item={item}
      active={active}
      ids={ids}
      onClick={onClick}
      className={cn(
        "group/row flex items-start gap-3 rounded-item px-3 py-2.5 transition-colors",
        active ? "bg-surface-2" : "hover:bg-surface-2",
        className,
      )}
    >
      <Icon
        name={item.icon}
        size={16}
        className={cn(
          "mt-0.5 shrink-0 transition-colors",
          active ? "text-fg" : "text-fg-subtle group-hover/row:text-fg",
        )}
      />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-fg">{item.label}</span>
        <span className="mt-0.5 block truncate text-xs text-fg-subtle">{item.hint}</span>
      </span>
      {trailing}
    </NavLink>
  );
}

/** Card frame shared by the agent pages and the posts: a 16:10 visual, a title, one line. */
const cardFrame = (active: boolean) =>
  cn(
    "flex w-full min-w-0 flex-col gap-2.5 rounded-tile p-2 transition-colors",
    active ? "bg-surface-2" : "hover:bg-surface-2",
  );
const cardMedia = "relative block aspect-[16/10] overflow-hidden rounded-item bg-surface";

function CardText({ title, line }: { title: string; line: string }) {
  return (
    <span className="block px-1 pb-0.5">
      <span className="line-clamp-2 block text-sm font-medium text-fg">{title}</span>
      <span className="mt-0.5 block text-xs text-fg-subtle">{line}</span>
    </span>
  );
}

/** Both latest posts have a cover: show them as cards. Otherwise they read better as plain rows
 *  than as two empty image frames. */
const hasCovers = (
  posts: readonly LatestPost[],
): posts is (LatestPost & {
  image: NonNullable<LatestPost["image"]>;
})[] => posts.length > 0 && posts.every((post) => post.image);

/** A post with its cover. */
function PostCard({
  post,
  active,
  onClick,
}: {
  post: LatestPost & { image: NonNullable<LatestPost["image"]> };
  active: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      to="/blog/$slug"
      params={{ slug: post.slug }}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cardFrame(active)}
    >
      <span className={cardMedia}>
        <img
          src={blogImageUrl(post.image.url, 360)}
          srcSet={blogImageSrcSet(post.image.url, 360)}
          sizes="16rem"
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="absolute inset-0 size-full object-cover"
        />
      </span>
      <CardText title={post.title} line={`${post.readingMinutes} min read`} />
    </Link>
  );
}

/** A post without a cover: its title and reading time, like the rows below it. */
function PostRow({
  post,
  active,
  onClick,
}: {
  post: LatestPost;
  active: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      to="/blog/$slug"
      params={{ slug: post.slug }}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "block rounded-item px-3 py-2.5 transition-colors",
        active ? "bg-surface-2" : "hover:bg-surface-2",
      )}
    >
      <span className="line-clamp-2 block text-sm font-medium text-fg">{post.title}</span>
      <span className="mt-0.5 block text-xs text-fg-subtle">{post.readingMinutes} min read</span>
    </Link>
  );
}

/** The agents Kesai's MCP is set up for, shown on the MCP row so people spot their own tool. */
export function AgentMarks({ className }: { className?: string }) {
  return (
    <span className={cn("flex shrink-0 items-center gap-1 self-center", className)}>
      <ClientMark id="claude-code" size={16} className="rounded-mini" />
      <ClientMark id="cursor" size={16} className="rounded-mini" />
      <ClientMark id="codex" size={16} className="rounded-mini" />
    </span>
  );
}

export function RowList({
  items,
  isActive,
  onPick,
}: {
  items: readonly NavItem[];
  isActive: (item: NavItem) => boolean;
  onPick?: () => void;
}) {
  return (
    <ul>
      {items.map((item) => (
        <li key={item.key}>
          <NavRow
            item={item}
            active={isActive(item)}
            onClick={onPick}
            trailing={item.key === "mcp" ? <AgentMarks /> : undefined}
          />
        </li>
      ))}
    </ul>
  );
}

/** A menu's content: every page as a row on the left, and a real screen of the hovered or focused
 *  page on the right. The preview starts on the current page (or the first one) and swaps at once,
 *  with no animation: it answers "what's behind this link" while the pointer is on it. */
export function PreviewGroup({
  group,
  isActive,
  onPick,
}: {
  group: NavGroup;
  isActive: (item: NavItem) => boolean;
  onPick?: () => void;
}) {
  const ids = shortlist.use();
  const withImage = group.items.filter((item) => item.image);
  const start = withImage.find(isActive) ?? withImage[0];
  const [shown, setShown] = useState(start?.key);
  const preview = withImage.find((item) => item.key === shown) ?? start;
  return (
    <div className="flex gap-2">
      <ul className="w-72">
        {group.items.map((item) => (
          <li
            key={item.key}
            onPointerEnter={() => item.image && setShown(item.key)}
            onFocus={() => item.image && setShown(item.key)}
          >
            <NavRow
              item={item}
              active={isActive(item)}
              onClick={onPick}
              trailing={item.key === "mcp" ? <AgentMarks /> : undefined}
            />
          </li>
        ))}
      </ul>
      {preview?.image && (
        // A second, larger target for the previewed page; the row is the accessible link.
        <NavLink
          item={preview}
          active={false}
          ids={ids}
          onClick={onPick}
          className="relative block w-64 shrink-0 self-stretch overflow-hidden rounded-tile bg-surface"
        >
          <img
            key={preview.key}
            src={preview.image}
            alt=""
            width={360}
            height={225}
            decoding="async"
            draggable={false}
            className="absolute inset-0 size-full object-cover object-left-top"
          />
          <span className="sr-only">{preview.label}</span>
        </NavLink>
      )}
    </div>
  );
}

/** The Resources group's content: the two latest posts as cards, then the blog and other rows. */
export function ResourcesGroup({
  cmsEnabled,
  isActive,
  onPick,
}: {
  cmsEnabled: boolean;
  isActive: (item: NavItem) => boolean;
  onPick?: () => void;
}) {
  const pathname = usePathname();
  const posts = useLatestPosts(cmsEnabled);
  return (
    <div className="flex flex-col gap-1">
      {/* Posts appear once loaded, with no placeholder that could collapse under the cursor.
          Desktop prefetches on idle, so they are normally ready before the menu opens. */}
      {posts && hasCovers(posts) ? (
        <ul className="grid grid-cols-2 gap-1" aria-label="Latest posts">
          {posts.map((post) => (
            <li key={post.slug} className="flex">
              <PostCard post={post} active={pathname === `/blog/${post.slug}`} onClick={onPick} />
            </li>
          ))}
        </ul>
      ) : posts && posts.length > 0 ? (
        <section aria-labelledby="latest-posts" className="border-b border-line/60 pb-1">
          <h3 id="latest-posts" className="px-3 pt-2 pb-1 text-xs font-medium text-fg-subtle">
            Latest posts
          </h3>
          <ul>
            {posts.map((post) => (
              <li key={post.slug}>
                <PostRow post={post} active={pathname === `/blog/${post.slug}`} onClick={onPick} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <RowList items={groupItems(RESOURCES, cmsEnabled)} isActive={isActive} onPick={onPick} />
    </div>
  );
}

type MenuKey = NavGroup["key"];
const MENUS: readonly NavGroup[] = [BROWSE, AGENTS, RESOURCES];

export function NavMenus({ cmsEnabled }: { cmsEnabled: boolean }) {
  const pathname = usePathname();
  const hash = useLocationHash();
  const _ids = shortlist.use();
  const [open, setOpen] = useState<MenuKey | null>(null);
  const root = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hoverOpenedAt = useRef(0);
  const isActive = (item: NavItem) => isActiveItem(item, pathname, hash);
  const posts = useLatestPosts(cmsEnabled);
  const close = () => setOpen(null);
  const clear = () => clearTimeout(timer.current);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Warm the latest posts once the page is idle, so Resources opens with its covers ready.
  useEffect(() => {
    if (!cmsEnabled || !window.matchMedia("(min-width: 64rem)").matches) return;
    const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1500));
    const id = idle(() => loadLatestPosts());
    return () => (window.cancelIdleCallback ?? clearTimeout)(id as number);
  }, [cmsEnabled]);

  // Close on navigation (also covers the hash change for MCP).
  useEffect(() => {
    if (pathname || hash) setOpen(null);
  }, [pathname, hash]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const trigger = root.current?.querySelector<HTMLElement>(`[aria-controls="menu-${open}"]`);
      setOpen(null);
      trigger?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const intent = (key: MenuKey) => {
    if (key === "resources" && cmsEnabled) loadLatestPosts();
  };

  return (
    <nav
      ref={root}
      aria-label="Main"
      className="hidden items-center gap-0.5 lg:flex"
      // Tabbing out of the nav closes the open menu.
      onBlur={(e) => {
        if (!root.current?.contains(e.relatedTarget as Node | null)) setOpen(null);
      }}
    >
      {MENUS.map((group) => {
        const key = group.key as MenuKey;
        const expanded = open === key;
        const current = groupItems(group, cmsEnabled).some(isActive);
        return (
          <div
            key={key}
            className="relative"
            onPointerEnter={(e) => {
              if (e.pointerType !== "mouse") return;
              clear();
              intent(key);
              if (open) {
                setOpen(key);
                return;
              }
              timer.current = setTimeout(() => {
                hoverOpenedAt.current = Date.now();
                setOpen(key);
              }, OPEN_DELAY);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType !== "mouse") return;
              clear();
              timer.current = setTimeout(close, CLOSE_DELAY);
            }}
          >
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={`menu-${key}`}
              className={cn(barItem, barItemState(current || expanded), "pr-2.5")}
              onFocus={() => intent(key)}
              onClick={() => {
                clear();
                // A click right after hover opened the menu confirms it rather than closing it.
                if (expanded && Date.now() - hoverOpenedAt.current < 400) return;
                setOpen(expanded ? null : key);
              }}
              onKeyDown={(e) => {
                if (e.key !== "ArrowDown") return;
                e.preventDefault();
                setOpen(key);
                requestAnimationFrame(() =>
                  root.current?.querySelector<HTMLElement>(`#menu-${key} a`)?.focus(),
                );
              }}
            >
              {group.label}
              <Icon
                name="chevronDown"
                size={14}
                className={cn(
                  "text-fg-subtle transition-transform duration-200",
                  expanded && "rotate-180",
                )}
              />
            </button>
            <div
              id={`menu-${key}`}
              hidden={!expanded}
              className="absolute top-full left-0 z-50 pt-2"
            >
              <div
                className={cn(
                  "rounded-card bg-bg-raised p-2 shadow-pop animate-[pop-in_0.16s_var(--ease-out)]",
                  // List plus preview sizes itself; post cards need two columns; post titles need room.
                  key !== "resources"
                    ? undefined
                    : posts && hasCovers(posts)
                      ? "w-136"
                      : posts && posts.length > 0
                        ? "w-96"
                        : "w-80",
                )}
              >
                {key !== "resources" ? (
                  <PreviewGroup group={group} isActive={isActive} onPick={close} />
                ) : (
                  <ResourcesGroup cmsEnabled={cmsEnabled} isActive={isActive} onPick={close} />
                )}
              </div>
            </div>
          </div>
        );
      })}
    </nav>
  );
}
