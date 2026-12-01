import type { SVGProps } from "react";
import { ICONS, type IconName } from "./icons.ts";

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "name"> {
  name: IconName;
  size?: number;
  filled?: boolean;
  /** Accessible name. Without one the icon is decorative and hidden from assistive tech. */
  label?: string;
}

export function Icon({ name, size = 16, filled = false, label, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      {...props}
    >
      <path d={ICONS[name]} />
    </svg>
  );
}
