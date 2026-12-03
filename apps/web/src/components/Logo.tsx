import { cn } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { site } from "../lib/site.ts";

/** The mark: two components standing side by side, one picked (cobalt). */
export function Mark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0", className)}
    >
      <rect x="2" y="3" width="9" height="18" rx="4.5" fill="currentColor" />
      <rect x="13" y="3" width="9" height="18" rx="4.5" fill="var(--accent)" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      className={cn("group flex min-h-10 min-w-0 items-center gap-2.5", className)}
      aria-label={`${site.SITE_NAME} home`}
    >
      <Mark size={22} className="text-fg" />
      <span className="truncate text-ui font-semibold tracking-[-0.03em] text-fg">
        {site.SITE_NAME}
      </span>
    </Link>
  );
}
