import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./cn.ts";
import {
  type ButtonSize,
  type ButtonVariant,
  badge as badgeClass,
  button as buttonClass,
  card as cardClass,
} from "./styles.ts";

export { Icon, type IconProps } from "./Icon.tsx";
export { ICONS, type IconName, isIconName } from "./icons.ts";
export { type Segment, SegmentedControl, type SegmentedControlProps } from "./SegmentedControl.tsx";
export * from "./styles.ts";
export { OG, THEME_COLOR } from "./tokens.ts";
export { cn };

export interface ButtonProps extends ComponentPropsWithoutRef<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "secondary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}

export function Badge({ className, ...props }: ComponentPropsWithoutRef<"span">) {
  return <span className={cn(badgeClass, className)} {...props} />;
}

export interface CardProps extends ComponentPropsWithoutRef<"div"> {
  /** Adds a hover fill for cards that are links or buttons. */
  interactive?: boolean;
}

export function Card({ interactive = false, className, ...props }: CardProps) {
  return <div className={cardClass(interactive, cn("p-5", className))} {...props} />;
}
