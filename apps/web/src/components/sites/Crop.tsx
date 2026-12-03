// The two pictures every Sites surface is built from: a real part cut out of its product, and the
// closest live component. Both are theme-aware (light page shows the light capture, dark page the
// dark one when the product has one).
import { cn } from "@cc/ui";
import type { CSSProperties } from "react";
import type { CropView, MatchEntry } from "../../lib/sites.server.ts";

/** Captures are taken at 1.5× device pixels: CSS size = image pixels / 1.5. */
export const CAPTURE_SCALE = 1.5;
/** The soft edge of a framed picture: a light shadow on light pages, a hairline + depth on dark. */
const WINDOW_SHADOW =
  "shadow-[0_1px_2px_oklch(0_0_0/0.12),0_10px_28px_-14px_oklch(0_0_0/0.4)] dark:shadow-[0_0_0_1px_oklch(1_0_0/0.06),0_14px_36px_-16px_oklch(0_0_0/0.9)]";
/** Never show a part bigger than this many times its real on-screen size (keeps it crisp). */
export const MAX_REAL_SCALE = 1.25;

/**
 * A real part as a framed window on a neutral stage: its own pixels with rounded corners and a
 * soft shadow, never wider than 1.25× its real size, so a tiny toggle and a whole dialog read at
 * a consistent scale and a light product's crop sits as a card on a dark page (not a white slab).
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
  const maxWidth = Math.round((crop.width / CAPTURE_SCALE) * MAX_REAL_SCALE);
  const img = (src: string, cls: string) => (
    <img
      src={src}
      alt={alt}
      width={crop.width}
      height={crop.height}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={cn(
        `max-h-full w-auto min-w-0 rounded-[10px] object-contain ${WINDOW_SHADOW}`,
        cls,
      )}
      style={{ maxWidth: `min(100%, ${maxWidth}px)` }}
    />
  );
  return (
    <div
      className={cn(
        "flex items-center justify-center overflow-hidden rounded-card bg-stage",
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
  window = false,
}: {
  entry: MatchEntry;
  className?: string;
  eager?: boolean;
  /** Framed like a crop (inset window on a neutral stage), for side-by-side pairs. */
  window?: boolean;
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
      className={cn(
        window
          ? `max-h-full w-auto min-w-0 rounded-[10px] object-contain text-transparent ${WINDOW_SHADOW}`
          : "absolute inset-0 size-full object-cover text-transparent",
        cls,
      )}
    />
  );
  if (window) {
    return (
      <div
        className={cn(
          "flex items-center justify-center overflow-hidden rounded-card bg-stage p-4",
          className,
        )}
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
