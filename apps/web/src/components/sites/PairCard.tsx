// A real part next to its closest live component: the gallery's unit, and the whole idea of Sites
// in one glance. Title on top (who), the pair (what it looks like, what to install), captions
// aligned under each picture.
import { cn } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import type { GalleryPart } from "../../lib/sites.server.ts";
import { LibMark } from "../CompareGrid.tsx";
import { CropStage, MatchThumb } from "./Crop.tsx";

export function PairCard({
  part,
  title,
  aside,
  eager = false,
}: {
  part: GalleryPart;
  /** Heading above the pair: the product on product cards, the product again on type views. */
  title: string;
  /** Right side of the heading row, e.g. "5 parts". */
  aside?: string;
  eager?: boolean;
}) {
  return (
    <Link
      to="/sites/$slug"
      params={{ slug: part.site }}
      search={{ part: part.key }}
      className="group flex min-w-0 flex-col gap-3 rounded-card outline-none"
    >
      <span className="flex items-baseline justify-between gap-3 px-1">
        <span className="truncate text-ui font-medium text-fg">{title}</span>
        {aside && <span className="shrink-0 text-meta text-fg-subtle tabular-nums">{aside}</span>}
      </span>
      <span
        className={cn(
          "grid grid-cols-2 gap-2 rounded-card transition-transform duration-200 ease-out group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0",
          "group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-accent",
        )}
      >
        <CropStage
          crop={part.crop}
          alt={`${part.siteName}: ${part.label}`}
          eager={eager}
          pad="p-3"
          className="aspect-[16/10] shadow-tile transition-shadow duration-200 group-hover:shadow-lift dark:shadow-[0_0_0_1px_var(--line),var(--shadow-tile)]"
        />
        {part.match ? (
          <MatchThumb
            entry={part.match}
            eager={eager}
            className="aspect-[16/10] shadow-tile transition-shadow duration-200 group-hover:shadow-lift dark:shadow-[0_0_0_1px_var(--line),var(--shadow-tile)]"
          />
        ) : (
          <span className="flex aspect-[16/10] items-center justify-center rounded-card bg-surface p-4 text-center text-meta text-fg-subtle">
            No live {part.typeLabel.toLowerCase()} yet
          </span>
        )}
      </span>
      <span className="grid grid-cols-2 gap-2 px-1 text-meta">
        <span className="min-w-0">
          <span className="block truncate text-fg-muted">{part.label}</span>
          <span className="block truncate text-fg-subtle">{part.typeLabel}</span>
        </span>
        {part.match ? (
          <span className="flex min-w-0 items-start gap-2">
            <LibMark name={part.match.library} logo={part.match.logo} size="sm" />
            <span className="min-w-0">
              <span className="block truncate text-fg-muted">{part.match.library}</span>
              <span className="block truncate text-fg-subtle">Closest match</span>
            </span>
          </span>
        ) : (
          <span />
        )}
      </span>
    </Link>
  );
}
