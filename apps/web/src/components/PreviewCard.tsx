import type { CompareEntry } from "@cc/core";
import { Link } from "@tanstack/react-router";
import { LibMark } from "./CompareGrid.tsx";

/** One previewed component in a grid: its thumbnail, library and title. */
export function PreviewCard({
  entry: e,
  showLibrary = true,
  eager = false,
}: {
  entry: CompareEntry;
  showLibrary?: boolean;
  eager?: boolean;
}) {
  const toneStyle = e.tone
    ? ({ "--tone-dark": e.tone.dark, "--tone-light": e.tone.light } as Record<string, string>)
    : undefined;
  return (
    <Link
      to="/c/$lib/$"
      params={{ lib: e.lib, _splat: e.item }}
      className="group flex min-w-0 flex-col gap-3.5 rounded-card"
    >
      <div
        className="tone-stage relative aspect-[16/10] overflow-hidden rounded-card bg-stage shadow-tile transition-shadow duration-300 ease-out group-hover:shadow-lift"
        style={toneStyle}
      >
        {e.thumbs.light ? (
          <img
            src={e.thumbs.light}
            alt={`${e.library} ${e.title}`}
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            width={640}
            height={400}
            className="size-full object-cover object-top text-transparent transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-meta text-fg-subtle">
            {e.title}
          </span>
        )}
      </div>
      <div className="flex min-w-0 items-center gap-2.5 px-1">
        {showLibrary && <LibMark name={e.library} logo={e.logo} size="sm" />}
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-ui font-medium text-fg">
            {showLibrary ? e.library : e.title}
          </h3>
          <p className="truncate text-meta text-fg-subtle">
            {showLibrary ? e.title : e.adapterLabel}
          </p>
        </div>
      </div>
    </Link>
  );
}
