// Small shared pieces for showing references on /design: the product's mark and its measured specs
// as label/value pairs (the same values find_references returns).
import type { ScreenSpecs } from "@cc/core/sites";
import { cn } from "@cc/ui";
import type { DesignReference } from "../../lib/sites.server.ts";
import { SiteLogo } from "../sites/SiteLogo.tsx";

export function RefMark({ site }: { site: DesignReference["site"] }) {
  return <SiteLogo name={site.name} logo={site.logo} size={16} />;
}

const px = (v: readonly number[] | undefined) => (v?.length ? `${v.join(", ")}px` : null);

/** Type, spacing, radius and control height, in that order; missing values are left out. */
export function specLines(s: ScreenSpecs): [string, string][] {
  const lines: [string, string | null][] = [
    ["Type", px(s.typeSizes)],
    ["Spacing", px(s.spacing)],
    ["Radius", px(s.radius)],
    ["Controls", s.controlHeight ? `${s.controlHeight}px` : null],
  ];
  return lines.filter((l): l is [string, string] => l[1] !== null);
}

/** A reference screen in the current theme (its dark capture on dark pages, when it has one). */
export function Shot({ r, className }: { r: DesignReference; className?: string }) {
  const base = "aspect-[16/10] w-full rounded-tile bg-stage object-cover object-top shadow-tile";
  const alt = `${r.site.name}, ${r.title}`;
  return r.imageDark ? (
    <>
      <img
        src={r.image}
        alt={alt}
        width={r.width}
        height={r.height}
        loading="lazy"
        decoding="async"
        className={cn(base, "dark:hidden", className)}
      />
      <img
        src={r.imageDark}
        alt={alt}
        width={r.width}
        height={r.height}
        loading="lazy"
        decoding="async"
        className={cn(base, "hidden dark:block", className)}
      />
    </>
  ) : (
    <img
      src={r.image}
      alt={alt}
      width={r.width}
      height={r.height}
      loading="lazy"
      decoding="async"
      className={cn(base, className)}
    />
  );
}
