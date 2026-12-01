// Class recipes shared by Astro components and React islands, so both render identically.
import { cx } from "./cx";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "accent";
export type ButtonSize = "sm" | "md" | "lg";

const base =
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap font-medium select-none transition-[background-color,color,box-shadow,transform] duration-150 ease-out active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45";
const variants: Record<ButtonVariant, string> = {
  primary: "bg-primary text-primary-fg hover:bg-primary/90",
  accent: "bg-accent text-accent-fg hover:bg-accent/90",
  secondary: "bg-surface-2 text-fg shadow-[inset_0_0_0_1px_var(--line)] hover:bg-surface-3",
  ghost: "text-fg-muted hover:bg-surface-2 hover:text-fg",
};
const sizes: Record<ButtonSize, string> = {
  sm: "h-8 rounded-[10px] px-3 text-[13px]",
  md: "h-9 rounded-[11px] px-3.5 text-sm",
  lg: "h-11 rounded-[13px] px-5 text-[15px]",
};
export const button = (variant: ButtonVariant = "secondary", size: ButtonSize = "md", extra?: string) => cx(base, variants[variant], sizes[size], extra);

const iconSizes: Record<ButtonSize, string> = { sm: "size-8 rounded-[10px]", md: "size-9 rounded-[11px]", lg: "size-11 rounded-[13px]" };
export const iconButton = (variant: ButtonVariant = "ghost", size: ButtonSize = "md", extra?: string) => cx(base, variants[variant], iconSizes[size], extra);

export const chip = (active = false, extra?: string) =>
  cx(
    "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors duration-150",
    active ? "bg-fg text-fg-inverse" : "bg-surface text-fg-muted shadow-[inset_0_0_0_1px_var(--line)] hover:bg-surface-2 hover:text-fg",
    extra,
  );
export const chipCount = (active = false) => cx("font-mono text-[11px] tabular-nums", active ? "opacity-60" : "text-fg-subtle");

export const segmented = "inline-flex items-center gap-0.5 rounded-[12px] bg-surface p-0.5 shadow-[inset_0_0_0_1px_var(--line)]";
export const segment = (active: boolean) =>
  cx(
    "inline-flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-medium transition-colors duration-150",
    active ? "bg-surface-3 text-fg shadow-[0_1px_2px_oklch(0_0_0/0.25)]" : "text-fg-muted hover:text-fg",
  );

export const card = (interactive = false, extra?: string) =>
  cx("relative rounded-[var(--radius-card)] bg-surface shadow-[var(--shadow-tile)]", interactive && "transition-colors duration-150 hover:bg-surface-2", extra);

export const kbd = "inline-flex h-5 min-w-5 items-center justify-center rounded-[6px] bg-surface-2 px-1.5 font-mono text-[11px] text-fg-muted shadow-[inset_0_-1px_0_var(--line-strong),inset_0_0_0_1px_var(--line)]";

export const input =
  "h-9 w-full rounded-[11px] bg-surface px-3 text-sm text-fg placeholder:text-fg-subtle shadow-[inset_0_0_0_1px_var(--line)] outline-none transition-shadow focus:shadow-[inset_0_0_0_1px_var(--line-strong),0_0_0_3px_var(--accent-soft)]";
