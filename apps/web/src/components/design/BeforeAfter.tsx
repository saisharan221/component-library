// Two screenshots of the same brief in one frame: drag the line (or use the arrow keys on it) to
// move between them. A native range input does the work, so it is keyboard and screen-reader
// operable with no script beyond one CSS variable; nothing animates on its own.
import { cn } from "@cc/ui";
import { type CSSProperties, useState } from "react";

export interface BeforeAfterProps {
  before: { src: string; label: string; alt?: string };
  after: { src: string; label: string; alt?: string };
  width: number;
  height: number;
  /** Names the slider for assistive tech ("Compare dashboard builds"). */
  name: string;
  /** Load at once (the first frame on the page) or when near. */
  eager?: boolean;
  className?: string;
}

export function BeforeAfter({
  before,
  after,
  width,
  height,
  name,
  eager = false,
  className,
}: BeforeAfterProps) {
  const [pos, setPos] = useState(50);
  const img = "absolute inset-0 size-full object-cover object-left-top select-none";
  return (
    <div
      className={cn(
        // On phones the frame crops to the top-left 4:3 of both builds, so they stay legible.
        "group relative isolate overflow-hidden rounded-tile bg-stage",
        "aspect-[4/3] sm:aspect-[var(--ratio)]",
        className,
      )}
      style={{ "--ratio": `${width} / ${height}`, "--pos": `${pos}%` } as CSSProperties}
    >
      <img
        src={after.src}
        alt={after.alt ?? `${after.label}: the build`}
        width={width}
        height={height}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
        className={img}
      />
      <img
        src={before.src}
        alt={before.alt ?? `${before.label}: the build`}
        width={width}
        height={height}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
        className={cn(img, "[clip-path:inset(0_calc(100%-var(--pos))_0_0)]")}
      />

      {/* The line and its grip; the input above it takes the pointer and the keys. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-[var(--pos)] w-0.5 -translate-x-1/2 bg-primary"
      >
        <span className="absolute top-1/2 left-1/2 flex h-10 w-6 -translate-1/2 items-center justify-center gap-1 rounded-full bg-primary shadow-lift group-has-[input:focus-visible]:outline-2 group-has-[input:focus-visible]:outline-offset-2 group-has-[input:focus-visible]:outline-accent">
          <span className="h-4 w-0.5 rounded-full bg-primary-fg/60" />
          <span className="h-4 w-0.5 rounded-full bg-primary-fg/60" />
        </span>
      </div>

      <span className="pointer-events-none absolute top-3 left-3 rounded-item bg-primary px-3 py-1 text-meta font-medium text-primary-fg">
        {before.label}
      </span>
      <span className="pointer-events-none absolute top-3 right-3 rounded-item bg-primary px-3 py-1 text-meta font-medium text-primary-fg">
        {after.label}
      </span>

      <input
        type="range"
        min={0}
        max={100}
        value={pos}
        onChange={(e) => setPos(Number(e.currentTarget.value))}
        aria-label={name}
        aria-valuetext={`${pos}% ${before.label}`}
        className="absolute inset-0 size-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}
