import { typeLabel } from "@cc/core";
import type { PartBox } from "@cc/core/sites";
import { badge, cn } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import type { SiteSummary } from "../../lib/sites.server.ts";

/** The outlined parts over a screenshot: the teardown idea, readable before anything is opened. */
export function PartOutlines({
  boxes,
  className,
}: {
  boxes: readonly PartBox[];
  className?: string;
}) {
  return (
    <span aria-hidden="true" className={cn("pointer-events-none absolute inset-0", className)}>
      {boxes.map((b) => (
        <span
          key={`${b.x}:${b.y}:${b.w}:${b.h}`}
          className="absolute rounded-[3px] shadow-[0_0_0_1.5px_var(--accent)] transition-opacity duration-200"
          style={{
            left: `${b.x * 100}%`,
            top: `${b.y * 100}%`,
            width: `${b.w * 100}%`,
            height: `${b.h * 100}%`,
          }}
        />
      ))}
    </span>
  );
}

/** One site in the gallery: its first screen with the parts outlined, name, category and types. */
export function SiteCard({ site: s, eager = false }: { site: SiteSummary; eager?: boolean }) {
  return (
    <Link
      to="/sites/$slug"
      params={{ slug: s.slug }}
      className="group flex min-w-0 flex-col gap-4 rounded-card outline-none"
    >
      <span className="relative block aspect-[16/10] overflow-hidden rounded-card bg-stage shadow-tile ring-1 ring-transparent transition-[box-shadow,transform] duration-200 ease-out group-hover:-translate-y-0.5 group-hover:shadow-lift group-hover:ring-line-strong group-focus-visible:ring-2 group-focus-visible:ring-accent motion-reduce:transition-none motion-reduce:group-hover:translate-y-0">
        <span
          className="absolute inset-x-0 top-0 block"
          style={{ aspectRatio: `${s.thumbWidth} / ${s.thumbHeight}` }}
        >
          <img
            src={s.thumb}
            alt={`${s.name}, ${s.screenCount === 1 ? "one screen" : `${s.screenCount} screens`} taken apart`}
            width={s.thumbWidth}
            height={s.thumbHeight}
            loading={eager ? "eager" : "lazy"}
            fetchPriority={eager ? "high" : "auto"}
            decoding="async"
            className="size-full object-cover object-top text-transparent"
          />
          <PartOutlines
            boxes={s.boxes}
            className="opacity-55 group-hover:opacity-100 group-focus-visible:opacity-100"
          />
        </span>
      </span>
      <span className="flex min-w-0 flex-col gap-1.5 px-1">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-ui font-medium text-fg">{s.name}</span>
          <span className="shrink-0 text-meta text-fg-subtle tabular-nums">
            {s.partCount} {s.partCount === 1 ? "part" : "parts"}
          </span>
        </span>
        <span className="text-meta text-fg-muted">
          {s.ossAlternativeTo
            ? `Open-source alternative to ${s.ossAlternativeTo}`
            : s.categoryLabel}
        </span>
        {s.types.length > 0 && (
          <span className="mt-1.5 flex flex-wrap gap-1.5">
            {s.types.slice(0, 4).map((t) => (
              <span key={t} className={badge}>
                {typeLabel(t)}
              </span>
            ))}
            {s.types.length > 4 && <span className={badge}>+{s.types.length - 4}</span>}
          </span>
        )}
      </span>
    </Link>
  );
}
