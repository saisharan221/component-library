// A component type as a card: a 16:10 collage of up to four libraries' versions, the type's name
// and a live count. Fewer than four previews fill the stage gracefully; none shows a quiet label.
import { cn } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import type { CSSProperties } from "react";

export interface TypeCardTile {
  id: string;
  library: string;
  cardLight: string;
  toneLight: string;
}

export interface TypeCardProps {
  type: string;
  label: string;
  /** Shown in the badge ("12 libraries"). */
  count: number;
  countLabel?: string;
  tiles: readonly TypeCardTile[];
  /** Where the card leads: the type's compare page (default) or its components page. */
  to?: "compare" | "components";
  /** An explicit URL overrides `to` (rendered as a plain anchor). */
  href?: string;
  eager?: boolean;
  className?: string;
}

/** Grid placement for 1–4 tiles: 1 fills; 2 split; 3 = one tall + two stacked; 4 = 2×2. */
const LAYOUT: Record<number, { grid: string; cells: string[] }> = {
  1: { grid: "grid-cols-1 grid-rows-1", cells: [""] },
  2: { grid: "grid-cols-2 grid-rows-1", cells: ["", ""] },
  3: { grid: "grid-cols-2 grid-rows-2", cells: ["row-span-2", "", ""] },
  4: { grid: "grid-cols-2 grid-rows-2", cells: ["", "", "", ""] },
};

function Tile({
  tile,
  eager,
  className,
}: {
  tile: TypeCardTile;
  eager: boolean;
  className: string;
}) {
  return (
    <div
      className={cn("relative overflow-hidden rounded-[0.625rem]", className)}
      style={{ backgroundColor: tile.toneLight } satisfies CSSProperties}
    >
      <img
        src={tile.cardLight}
        alt=""
        title={tile.library}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        width={320}
        height={200}
        className="size-full object-cover object-top text-transparent transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
      />
    </div>
  );
}

export function TypeCard({
  type,
  label,
  count,
  countLabel = count === 1 ? "library" : "libraries",
  tiles,
  to = "compare",
  href,
  eager = false,
  className,
}: TypeCardProps) {
  const shown = tiles.filter((t) => t.cardLight).slice(0, 4);
  const layout = LAYOUT[shown.length];
  const stage = (
    <div
      className="relative aspect-[16/10] overflow-hidden rounded-card bg-stage p-1.5 shadow-tile transition-[box-shadow,translate] duration-300 ease-out group-hover:-translate-y-0.5 group-hover:shadow-lift motion-reduce:group-hover:translate-y-0"
      style={shown[0] ? { backgroundColor: shown[0].toneLight } : undefined}
    >
      {layout ? (
        <div className={cn("grid size-full gap-1.5", layout.grid)}>
          {shown.map((t, i) => (
            <Tile key={t.id} tile={t} eager={eager} className={layout.cells[i] ?? ""} />
          ))}
        </div>
      ) : (
        <span className="absolute inset-0 flex items-center justify-center text-meta text-fg-subtle">
          {label}
        </span>
      )}
      {shown.length > 0 && (
        <span className="pointer-events-none absolute bottom-3 left-3 inline-flex h-7 translate-y-1 items-center rounded-full bg-bg/80 px-3 text-xs font-medium text-fg opacity-0 backdrop-blur-md transition-[opacity,translate] duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
          {shown.map((t) => t.library).join(" · ")}
        </span>
      )}
    </div>
  );
  const body = (
    <>
      {stage}
      <div className="mt-3 flex items-center gap-3 px-1 sm:mt-3.5">
        <h3 className="min-w-0 flex-1 truncate text-sm font-medium text-fg-muted transition-colors group-hover:text-fg sm:text-ui">
          {label}
        </h3>
        <span className="shrink-0 rounded-full bg-surface-2 px-2.5 py-0.5 font-mono text-2xs text-fg-muted tabular-nums">
          {count.toLocaleString("en")} {countLabel}
        </span>
      </div>
    </>
  );
  const cls = cn("group flex flex-col rounded-card outline-offset-4", className);
  if (href) {
    return (
      <a href={href} className={cls} data-type={type}>
        {body}
      </a>
    );
  }
  return to === "components" ? (
    <Link to="/components/$type" params={{ type }} className={cls} data-type={type}>
      {body}
    </Link>
  ) : (
    <Link to="/compare/$type" params={{ type }} className={cls} data-type={type}>
      {body}
    </Link>
  );
}
