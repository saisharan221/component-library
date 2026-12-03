// A product's own icon next to its name, for identification only: favicon scale, the icon as the
// product ships it (never recoloured or redrawn). A transparent mark that would vanish on one
// theme gets a quiet neutral tile on that theme only; with no icon, a neutral initial.
import { cn } from "@cc/ui";
import type { LogoView } from "../../lib/sites.server.ts";

export function SiteLogo({
  name,
  logo,
  size = 20,
  className,
}: {
  name: string;
  logo: LogoView | null | undefined;
  size?: 16 | 20 | 24;
  className?: string;
}) {
  const box = { width: size, height: size };
  if (!logo) {
    return (
      <span
        aria-hidden="true"
        style={box}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-[5px] bg-surface-2 text-[0.625rem] leading-none font-medium text-fg-muted",
          className,
        )}
      >
        {name.charAt(0).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      src={logo.url}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      style={box}
      className={cn(
        "shrink-0 rounded-[5px] object-contain",
        logo.tone === "dark" && "dark:bg-white dark:p-px",
        logo.tone === "light" && "bg-fg p-px dark:bg-transparent dark:p-0",
        className,
      )}
    />
  );
}
