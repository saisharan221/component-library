// Class recipes shared by every React surface, so controls render identically everywhere.
// Every control is a pill; every surface separates by fill and shadow, never by a faint outline.
import { cn } from "./cn.ts";

export type ButtonVariant = "accent" | "primary" | "secondary" | "outline" | "ghost";
export type ButtonSize = "sm" | "md" | "lg" | "xl";

const base =
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium tracking-[-0.005em] select-none transition-[background-color,color,box-shadow,transform] duration-200 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45";

const variants: Record<ButtonVariant, string> = {
  /** A coloured action inside a tool (Open all on a compare page). Cobalt. */
  accent: "bg-accent text-accent-fg hover:bg-accent-hover hover:shadow-accent",
  /** A strong action that isn't the screen's main one. */
  primary: "bg-primary text-primary-fg hover:bg-primary/88",
  secondary: "bg-surface-2 text-fg hover:bg-surface-3",
  /** Used on raised or busy backgrounds where a fill would merge; the edge is clearly visible. */
  outline: "text-fg shadow-[inset_0_0_0_1px_var(--line-strong)] hover:bg-surface-2",
  ghost: "text-fg-muted hover:bg-surface-2 hover:text-fg",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-8 px-3.5 text-meta",
  md: "h-10 px-[1.125rem] text-sm",
  lg: "h-12 px-6 text-ui",
  xl: "h-14 px-7 text-base",
};

const iconSizes: Record<ButtonSize, string> = {
  sm: "size-8",
  md: "size-10",
  lg: "size-12",
  xl: "size-14",
};

export function button(
  variant: ButtonVariant = "secondary",
  size: ButtonSize = "md",
  extra?: string,
): string {
  return cn(base, variants[variant], sizes[size], extra);
}

export function iconButton(
  variant: ButtonVariant = "ghost",
  size: ButtonSize = "md",
  extra?: string,
): string {
  return cn(base, variants[variant], iconSizes[size], extra);
}

/** A two-state button (Phone view, Dark previews…): filled when on. */
export function toggle(pressed: boolean, size: ButtonSize = "md", extra?: string): string {
  return cn(
    base,
    sizes[size],
    pressed
      ? "bg-primary text-primary-fg hover:bg-primary/88"
      : "bg-surface-2 text-fg-muted hover:bg-surface-3 hover:text-fg",
    extra,
  );
}

/** Space between buttons that sit together. Generous on purpose. */
export const buttonRow = "flex flex-wrap items-center gap-3";

export function chip(active = false, extra?: string): string {
  return cn(
    "inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-meta font-medium transition-colors duration-150",
    active
      ? "bg-primary text-primary-fg"
      : "bg-surface text-fg-muted hover:bg-surface-2 hover:text-fg",
    extra,
  );
}

export function chipCount(active = false): string {
  return cn("font-mono text-2xs tabular-nums", active ? "opacity-60" : "text-fg-subtle");
}

export const segmented = "inline-flex items-center gap-1 rounded-full bg-surface-2 p-1";

export function segment(active: boolean): string {
  return cn(
    "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-meta font-medium transition-colors duration-150",
    active ? "bg-primary text-primary-fg" : "text-fg-muted hover:text-fg",
  );
}

export function card(interactive = false, extra?: string): string {
  return cn(
    "relative rounded-card bg-surface shadow-tile",
    interactive &&
      "transition-[background-color,box-shadow,transform] duration-200 ease-out hover:bg-surface-2",
    extra,
  );
}

export const kbd =
  "inline-flex h-5 min-w-5 items-center justify-center rounded-mini bg-surface-3 px-1.5 font-mono text-2xs text-fg-muted";

export const input =
  "h-10 w-full rounded-full bg-surface-2 px-4 text-sm text-fg placeholder:text-fg-subtle outline-none transition-shadow focus:shadow-[0_0_0_2px_var(--accent)]";

/** A row in a menu or popover. */
export const menuItem =
  "flex h-10 w-full items-center gap-2.5 rounded-item px-3 text-sm text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg";

/** Overlapping library marks ("who's in this comparison"). */
export const avatar = "size-7 shrink-0 rounded-full bg-surface-2 object-cover ring-2 ring-bg";

export const badge =
  "inline-flex items-center gap-1 rounded-mini bg-surface-2 px-2 py-0.5 text-2xs font-medium text-fg-muted";
