// A real part and the closest live component in one frame, joined by an arrow: "this, built with
// that". The gallery's unit, and the whole idea of Sites in one glance. Both tiles share a height
// and padding; captions sit under the tile they describe.
import { Icon } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import type { GalleryPart } from "../../lib/sites.server.ts";
import { LibMark } from "../CompareGrid.tsx";
import { CropStage, MatchThumb } from "./Crop.tsx";
import { SiteLogo } from "./SiteLogo.tsx";

export function PairCard({
  part,
  title,
  aside,
  eager = false,
}: {
  part: GalleryPart;
  /** Heading above the pair: the product. */
  title: string;
  /** Right side of the heading row, e.g. "5 parts". */
  aside?: string;
  eager?: boolean;
}) {
  const m = part.match;
  return (
    <Link
      to="/sites/$slug"
      params={{ slug: part.site }}
      search={{ part: part.key }}
      className="group flex min-w-0 flex-col gap-3 rounded-stage outline-none"
    >
      <span className="flex items-baseline justify-between gap-3 px-1">
        <span className="flex min-w-0 items-center gap-2">
          <SiteLogo name={title} logo={part.siteLogo} />
          <span className="truncate text-ui font-medium text-fg">{title}</span>
        </span>
        {aside && <span className="shrink-0 text-meta text-fg-subtle tabular-nums">{aside}</span>}
      </span>
      <span className="block rounded-stage bg-surface p-2 shadow-tile transition-[box-shadow,background-color] duration-200 group-hover:bg-surface-2 group-hover:shadow-lift group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-fg">
        <span className="relative grid grid-cols-2 gap-2">
          <CropStage
            crop={part.crop}
            alt={`${part.siteName}: ${part.label}`}
            eager={eager}
            pad="p-4"
            className="aspect-[16/10]"
          />
          {m ? (
            <MatchThumb entry={m} eager={eager} window className="aspect-[16/10]" />
          ) : (
            <span className="flex aspect-[16/10] items-center justify-center rounded-card bg-stage p-4 text-center text-meta text-fg-subtle">
              No live {part.typeLabel.toLowerCase()} yet
            </span>
          )}
          <span
            aria-hidden="true"
            className="absolute top-1/2 left-1/2 flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-surface text-fg-muted shadow-tile transition-colors group-hover:bg-surface-2"
          >
            <Icon name="arrowRight" size={13} />
          </span>
        </span>
        <span className="mt-2.5 grid grid-cols-2 gap-2 px-2 pb-1.5 text-meta">
          <span className="min-w-0">
            <span className="block truncate font-medium text-fg">{part.label}</span>
            <span className="block truncate text-fg-subtle">
              {part.siteName}, {part.typeLabel.toLowerCase()}
            </span>
          </span>
          {m ? (
            <span className="flex min-w-0 items-center gap-2">
              <LibMark name={m.library} logo={m.logo} size="sm" />
              <span className="min-w-0">
                <span className="block truncate font-medium text-fg">{m.library}</span>
                <span className="block truncate text-fg-subtle">{m.title}</span>
              </span>
            </span>
          ) : (
            <span />
          )}
        </span>
      </span>
    </Link>
  );
}
