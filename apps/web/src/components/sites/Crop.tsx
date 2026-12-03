// The two pictures every Sites surface is built from: a real part cut out of its product, and the
// closest live component. Both are theme-aware (light page shows the light capture, dark page the
// dark one when the product has one) and sit on a stage, so a pair always reads as a pair.
import { cn } from "@cc/ui";
import type { CSSProperties } from "react";
import type { CropView, MatchEntry } from "../../lib/sites.server.ts";

/**
 * A real part on a stage painted with the crop's own edge colour, so the crop blends in instead
 * of ending in a hard edge. Shown at most at its native pixel size, so small controls stay crisp.
 */
export function CropStage({
  crop,
  alt,
  className,
  eager = false,
  pad = "p-5",
}: {
  crop: CropView;
  alt: string;
  className?: string;
  eager?: boolean;
  pad?: string;
}) {
  const style = {
    "--tone-l": crop.tone.light,
    "--tone-d": crop.dark ? (crop.tone.dark ?? crop.tone.light) : crop.tone.light,
  } as CSSProperties;
  const img = (src: string, cls: string) => (
    <img
      src={src}
      alt={alt}
      width={crop.width}
      height={crop.height}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={cn("max-h-full w-auto min-w-0 object-contain", cls)}
      style={{ maxWidth: `min(100%, ${crop.width}px)` }}
    />
  );
  return (
    <div
      style={style}
      className={cn(
        "flex items-center justify-center overflow-hidden rounded-card bg-[var(--tone-l)] dark:bg-[var(--tone-d)]",
        pad,
        className,
      )}
    >
      {crop.dark ? (
        <>
          {img(crop.light, "dark:hidden")}
          {img(crop.dark, "hidden dark:block")}
        </>
      ) : (
        img(crop.light, "")
      )}
    </div>
  );
}

/** The closest component's 16:10 card image (the same framing the catalogue cards use). */
export function MatchThumb({
  entry: e,
  className,
  eager = false,
}: {
  entry: MatchEntry;
  className?: string;
  eager?: boolean;
}) {
  const tone = e.tone
    ? ({ "--tone-dark": e.tone.dark, "--tone-light": e.tone.light } as CSSProperties)
    : undefined;
  const dark = e.card.dark && e.card.dark !== e.card.light ? e.card.dark : null;
  const img = (src: string, cls: string) => (
    <img
      src={src}
      alt={`${e.library} ${e.title}`}
      width={1280}
      height={800}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={cn("absolute inset-0 size-full object-cover text-transparent", cls)}
    />
  );
  return (
    <div
      style={tone}
      className={cn("tone-stage relative overflow-hidden rounded-card bg-stage", className)}
    >
      {e.card.light &&
        (dark ? (
          <>
            {img(e.card.light, "dark:hidden")}
            {img(dark, "hidden dark:block")}
          </>
        ) : (
          img(e.card.light, "")
        ))}
    </div>
  );
}
