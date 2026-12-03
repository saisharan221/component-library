// Where the part lives, and the part itself, in one view: the screenshot zooms to the selected part
// (never past 1.5× its real size, so it stays crisp) with everything else dimmed. The other parts
// on the screen are quiet hotspots: hover shows a soft edge, click selects. "Whole screen" zooms
// out to the full capture. The zoom eases in 280ms to show where the eye moved (one element, no
// loop); reduced motion gets a cut.
import type { PartBox } from "@cc/core/sites";
import { cn, Icon } from "@cc/ui";
import { useEffect, useRef, useState } from "react";
import type { PartView, ScreenView } from "../../lib/sites.server.ts";
import { CAPTURE_SCALE } from "./Crop.tsx";

/** Frame proportions: wide on desktop; taller on phones so the zoomed part has room. */
const FRAME = { wide: 16 / 10, tall: 4 / 3 };
/** The selected part fills at most this share of the frame (more on narrow, taller frames). */
const FILL = { wide: 0.62, tall: 0.86 };
/** Never show the screen bigger than this many times its real on-screen size. */
const MAX_REAL = 1.5;

export interface ViewTransform {
  /** Image width as a multiple of the frame width. */
  zoom: number;
  /** Offset of the image's top-left corner, in frame widths. */
  x: number;
  y: number;
}

/**
 * Zoom and offset that centre `box` in a frame of aspect `frame` (width / height), for an image of
 * aspect `image` whose real CSS width is `realWidth`, shown in a frame `frameWidth` CSS px wide.
 * With no box, the whole image fits. The image always covers the frame where it can.
 */
export function viewFor(
  box: PartBox | null,
  image: number,
  frame: number,
  realWidth: number,
  frameWidth: number,
  fill = FILL.wide,
): ViewTransform {
  const fit = Math.min(1, image / frame);
  const frameH = 1 / frame;
  if (!box) {
    const h = fit / image;
    return { zoom: fit, x: (1 - fit) / 2, y: (frameH - h) / 2 };
  }
  const maxZoom = Math.max(fit, (MAX_REAL * realWidth) / Math.max(1, frameWidth));
  const want = Math.min(fill / box.w, (fill * frameH * image) / box.h);
  const zoom = Math.min(maxZoom, Math.max(fit, want));
  const imgH = zoom / image;
  const clamp = (v: number, size: number, span: number) =>
    size <= span ? (span - size) / 2 : Math.min(0, Math.max(span - size, v));
  const x = clamp(0.5 - (box.x + box.w / 2) * zoom, zoom, 1);
  const y = clamp(frameH / 2 - (box.y + box.h / 2) * imgH, imgH, frameH);
  return { zoom, x, y };
}

function pct(b: PartBox) {
  return {
    left: `${b.x * 100}%`,
    top: `${b.y * 100}%`,
    width: `${b.w * 100}%`,
    height: `${b.h * 100}%`,
  };
}

export function SpotlightViewer({
  siteName,
  screen,
  parts,
  selected,
  onSelect,
}: {
  siteName: string;
  screen: ScreenView;
  parts: readonly PartView[];
  selected: PartView | null;
  onSelect: (key: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [tall, setTall] = useState(false);
  const [whole, setWhole] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const w = entry?.contentRect.width ?? 0;
      setWidth(w);
      setTall(w < 560);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // A new part brings the zoom back.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset when the selection changes.
  useEffect(() => setWhole(false), [selected?.key]);

  const frame = tall ? FRAME.tall : FRAME.wide;
  const image = screen.width / screen.height;
  const box = whole ? null : (selected?.box ?? null);
  const view = viewFor(
    box,
    image,
    frame,
    screen.width,
    width || screen.width / CAPTURE_SCALE,
    tall ? FILL.tall : FILL.wide,
  );
  const ready = width > 0;
  const alt = `${siteName}: ${screen.title}`;
  const imgCls = "absolute inset-0 size-full select-none";

  return (
    <figure className="min-w-0">
      <div
        ref={ref}
        className="relative overflow-hidden rounded-stage bg-stage shadow-tile"
        style={{ aspectRatio: `${frame}` }}
      >
        <div
          className={cn(
            // Sized at the zoomed width and only translated (never CSS-scaled), so the browser draws
            // the screenshot from its full-resolution pixels instead of stretching a small bitmap.
            "absolute top-0 left-0",
            ready &&
              "transition-[width,transform] duration-[280ms] ease-out motion-reduce:transition-none",
          )}
          style={{
            width: ready ? view.zoom * width : "100%",
            aspectRatio: `${image}`,
            transform: ready ? `translate(${view.x * width}px, ${view.y * width}px)` : undefined,
            visibility: ready ? "visible" : "hidden",
          }}
        >
          <img
            src={screen.imageLight}
            alt={alt}
            width={screen.width}
            height={screen.height}
            decoding="async"
            fetchPriority="high"
            className={cn(imgCls, screen.imageDark && "dark:hidden")}
          />
          {screen.imageDark && (
            <img
              src={screen.imageDark}
              alt={alt}
              width={screen.width}
              height={screen.height}
              decoding="async"
              className={cn(imgCls, "hidden dark:block")}
            />
          )}
          {selected && !whole && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute rounded-[3px] shadow-[0_0_0_1px_oklch(0.2_0.01_268/0.32),0_0_0_9999px_oklch(0.985_0.003_260/0.66)] dark:shadow-[0_0_0_1px_oklch(1_0_0/0.7),0_0_0_9999px_oklch(0.12_0.006_268/0.6)]"
              style={pct(selected.box)}
            />
          )}
          {parts.map((p) => {
            const on = p.key === selected?.key;
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => onSelect(p.key)}
                aria-label={`${p.label}, ${p.typeLabel}`}
                aria-pressed={on}
                title={p.label}
                tabIndex={-1}
                className={cn(
                  "absolute rounded-[3px] transition-[background-color,box-shadow] duration-150",
                  on && !whole
                    ? "cursor-default"
                    : "hover:bg-fg/5 hover:shadow-[0_0_0_1px_oklch(0.2_0.01_268/0.35)] dark:hover:shadow-[0_0_0_1px_oklch(1_0_0/0.6)]",
                  whole &&
                    on &&
                    "shadow-[0_0_0_1px_oklch(0.2_0.01_268/0.45)] dark:shadow-[0_0_0_1px_oklch(1_0_0/0.8)]",
                )}
                style={pct(p.box)}
              />
            );
          })}
        </div>

        <span className="pointer-events-none absolute bottom-3 left-3 max-w-[60%] truncate rounded-full bg-bg/80 px-3 py-1.5 text-meta text-fg-muted backdrop-blur-md">
          {screen.title}
        </span>
        {selected && (
          <button
            type="button"
            onClick={() => setWhole((v) => !v)}
            aria-pressed={whole}
            title={whole ? "Zoom back to the part" : "Show the whole screen"}
            className="absolute right-3 bottom-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-bg/80 px-3 text-meta font-medium text-fg backdrop-blur-md transition-colors hover:bg-bg"
          >
            <Icon name={whole ? "collapse" : "expand"} size={13} />
            {whole ? "Zoom in" : "Whole screen"}
          </button>
        )}
      </div>
    </figure>
  );
}
