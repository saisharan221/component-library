// The header's main nav: the catalogue as plain links (Compare, Components, Libraries, Sites say
// what Kesai has at a glance) and the agent side as one menu, because the design workflow, the tells
// catalogue and the MCP server are one product. The menu shows a real screen from each page, so
// people see what they will get before they click. It opens on click, ↓ or hover (after a short
// intent delay, so a pointer passing by opens nothing) and closes on Escape, outside click,
// tabbing away and navigation.
import { cn, Icon } from "@cc/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { AGENTS, BROWSE, isActiveItem, type NavItem } from "../lib/nav.ts";
import { shortlist } from "../lib/store.ts";
import { NavLink, useLocationHash, usePathname } from "./Header.tsx";
import { ClientMark } from "./landing/ClientMark.tsx";

/** Hover must rest this long before the menu opens, so a pointer passing by opens nothing. */
const OPEN_DELAY = 90;
/** Leaving the trigger for the panel crosses a small gap; this keeps the panel open across it. */
const CLOSE_DELAY = 180;

/** Pill shared by every item in the bar (links and the menu trigger), so it reads as one row. */
export const barItem =
  "inline-flex h-9 items-center gap-1 rounded-full px-3 text-sm font-medium whitespace-nowrap transition-colors";
export const barItemState = (active: boolean) =>
  active ? "bg-surface text-fg" : "text-fg-muted hover:bg-surface/60 hover:text-fg";

/** One page with its context line: the drawer's rows and the MCP row in the Agents menu. */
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

/** A page with a real screen from it: the design workflow's result, the tells' before and after. */
export function NavCard({
  item,
  active,
  onClick,
}: {
  item: NavItem;
  active: boolean;
  onClick?: () => void;
}) {
  const ids = shortlist.use();
  return (
    <NavLink
      item={item}
      active={active}
      ids={ids}
      onClick={onClick}
      className={cn(
        "flex w-full min-w-0 flex-col gap-2.5 rounded-tile p-2 transition-colors",
        active ? "bg-surface-2" : "hover:bg-surface-2",
      )}
    >
      {item.image && (
        <span className="block aspect-[16/10] overflow-hidden rounded-item bg-surface">
          <img
            src={item.image}
            alt=""
            width={360}
            height={225}
            loading="lazy"
            decoding="async"
            draggable={false}
            className="size-full object-cover object-left-top"
          />
        </span>
      )}
      <span className="block px-1 pb-0.5">
        <span className="block text-sm font-medium text-fg">{item.label}</span>
        <span className="mt-0.5 block text-xs text-fg-subtle">{item.hint}</span>
      </span>
    </NavLink>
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

/** The Agents group's content: the pages with a screen as cards, then the MCP row. */
export function AgentsGroup({
  isActive,
  onPick,
}: {
  isActive: (item: NavItem) => boolean;
  onPick?: () => void;
}) {
  const cards = AGENTS.items.filter((item) => item.image);
  const rows = AGENTS.items.filter((item) => !item.image);
  return (
    <div className="flex flex-col gap-1">
      <ul className="grid grid-cols-2 gap-1">
        {cards.map((item) => (
          <li key={item.key} className="flex">
            <NavCard item={item} active={isActive(item)} onClick={onPick} />
          </li>
        ))}
      </ul>
      <ul>
        {rows.map((item) => (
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
    </div>
  );
}

export function NavMenus({
  children,
}: {
  /** Plain links that sit after the menu (Blog). */
  children?: ReactNode;
}) {
  const pathname = usePathname();
  const hash = useLocationHash();
  const ids = shortlist.use();
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hoverOpenedAt = useRef(0);
  const isActive = (item: NavItem) => isActiveItem(item, pathname, hash);
  const close = () => setOpen(false);
  const clear = () => clearTimeout(timer.current);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Close on navigation (also covers the hash change for MCP).
  useEffect(() => {
    if (pathname || hash) setOpen(false);
  }, [pathname, hash]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const agentsCurrent = AGENTS.items.some(isActive);

  return (
    <nav aria-label="Main" className="hidden items-center gap-0.5 lg:flex">
      {BROWSE.items.map((item) => {
        const active = isActive(item);
        return (
          <NavLink
            key={item.key}
            item={item}
            active={active}
            ids={ids}
            className={cn(barItem, barItemState(active))}
          >
            {item.label}
          </NavLink>
        );
      })}

      {/* biome-ignore lint/a11y/noStaticElementInteractions: hover intent and focus-out only; the button is the control and works by click and keyboard */}
      <div
        ref={menu}
        className="relative"
        onPointerEnter={(e) => {
          if (e.pointerType !== "mouse") return;
          clear();
          if (open) return;
          timer.current = setTimeout(() => {
            hoverOpenedAt.current = Date.now();
            setOpen(true);
          }, OPEN_DELAY);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== "mouse") return;
          clear();
          timer.current = setTimeout(close, CLOSE_DELAY);
        }}
        // Tabbing out of the menu closes it.
        onBlur={(e) => {
          if (!menu.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
        }}
      >
        <button
          ref={trigger}
          type="button"
          aria-expanded={open}
          aria-controls="menu-agents"
          className={cn(barItem, barItemState(agentsCurrent || open), "pr-2.5")}
          onClick={() => {
            clear();
            // A click right after hover opened the menu confirms it rather than closing it.
            if (open && Date.now() - hoverOpenedAt.current < 400) return;
            setOpen(!open);
          }}
          onKeyDown={(e) => {
            if (e.key !== "ArrowDown") return;
            e.preventDefault();
            setOpen(true);
            requestAnimationFrame(() =>
              menu.current?.querySelector<HTMLElement>("#menu-agents a")?.focus(),
            );
          }}
        >
          {AGENTS.label}
          <Icon
            name="chevronDown"
            size={14}
            className={cn("text-fg-subtle transition-transform duration-200", open && "rotate-180")}
          />
        </button>
        <div id="menu-agents" hidden={!open} className="absolute top-full left-0 z-50 pt-2">
          <div className="w-136 rounded-card bg-bg-raised p-2 shadow-pop animate-[pop-in_0.16s_var(--ease-out)]">
            <AgentsGroup isActive={isActive} onPick={close} />
          </div>
        </div>
      </div>

      {children}
    </nav>
  );
}
