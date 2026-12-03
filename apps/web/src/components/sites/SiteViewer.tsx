// The selected screen at full width with every approved part as a focusable, labelled button over
// it. Tab or the arrow keys walk the parts; Enter/Space or a click selects one; Escape clears.
import type { PartBox } from "@cc/core/sites";
import { cn } from "@cc/ui";
import { type KeyboardEvent, useRef } from "react";
import type { PartView, ScreenView } from "../../lib/sites.server.ts";

interface ViewerProps {
  siteName: string;
  screen: ScreenView;
  parts: readonly PartView[];
  selected: string | null;
  onSelect: (key: string | null) => void;
  /** Desktop screenshot (with light/dark) or the phone capture. */
  variant: "desktop" | "phone";
  className?: string;
}

function boxStyle(b: PartBox) {
  return {
    left: `${b.x * 100}%`,
    top: `${b.y * 100}%`,
    width: `${b.w * 100}%`,
    height: `${b.h * 100}%`,
  };
}

export function SiteViewer({
  siteName,
  screen,
  parts,
  selected,
  onSelect,
  variant,
  className,
}: ViewerProps) {
  const listRef = useRef<HTMLFieldSetElement>(null);
  const phone = variant === "phone";
  const width = phone ? (screen.phoneWidth ?? 390) : screen.width;
  const height = phone ? (screen.phoneHeight ?? 844) : screen.height;
  const placed = parts.flatMap((p) => {
    const box = phone ? p.boxPhone : p.box;
    return box ? [{ part: p, box }] : [];
  });
  const alt = `${siteName}: ${screen.title}`;

  const onKeyDown = (event: KeyboardEvent<HTMLFieldSetElement>) => {
    const buttons = [...(listRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "Escape" && selected) {
      event.preventDefault();
      onSelect(null);
      return;
    }
    if (at === -1) return;
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (!step) return;
    event.preventDefault();
    const next = buttons[(at + step + buttons.length) % buttons.length];
    next?.focus();
    const key = next?.dataset.part;
    if (key) onSelect(key);
  };

  return (
    <figure className={cn("min-w-0", className)}>
      <div
        className={cn(
          "relative overflow-hidden rounded-card bg-stage shadow-tile",
          phone && "mx-auto max-w-[24rem]",
        )}
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        {phone && screen.imagePhone ? (
          <img
            src={screen.imagePhone}
            alt={alt}
            width={width}
            height={height}
            decoding="async"
            className="absolute inset-0 size-full"
          />
        ) : (
          <>
            <img
              src={screen.imageLight}
              srcSet={`${screen.thumb} 960w, ${screen.imageLight} 2160w`}
              sizes="(min-width: 1024px) 62vw, 100vw"
              alt={alt}
              width={width}
              height={height}
              decoding="async"
              fetchPriority="high"
              className={cn("absolute inset-0 size-full", screen.imageDark && "dark:hidden")}
            />
            {screen.imageDark && (
              <img
                src={screen.imageDark}
                alt={alt}
                width={width}
                height={height}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 hidden size-full dark:block"
              />
            )}
          </>
        )}
        <fieldset
          ref={listRef}
          aria-label={`Parts of ${screen.title}`}
          className="absolute inset-0 m-0 min-w-0 border-0 p-0"
          onKeyDown={onKeyDown}
        >
          {placed.map(({ part, box }) => {
            const on = part.key === selected;
            return (
              <button
                key={part.key}
                type="button"
                data-part={part.key}
                aria-pressed={on}
                aria-controls="site-part-panel"
                aria-label={`${part.label}, ${part.typeLabel}`}
                title={`${part.label} (${part.typeLabel})`}
                onClick={() => onSelect(on ? null : part.key)}
                style={boxStyle(box)}
                className={cn(
                  "group absolute rounded-[4px] outline-none transition-[box-shadow,background-color] duration-150",
                  on
                    ? "bg-accent/10 shadow-[0_0_0_2px_var(--accent),0_0_0_9999px_oklch(0_0_0/28%)]"
                    : "shadow-[0_0_0_1.5px_color-mix(in_oklch,var(--accent)_70%,transparent)] hover:bg-accent/8 hover:shadow-[0_0_0_2px_var(--accent)]",
                  "focus-visible:shadow-[0_0_0_2px_var(--bg),0_0_0_4px_var(--accent)]",
                )}
              >
                <span
                  className={cn(
                    "pointer-events-none absolute -top-px left-[-1px] -translate-y-full rounded-t-[4px] bg-accent px-1.5 py-0.5 text-2xs font-medium whitespace-nowrap text-accent-fg transition-opacity duration-150",
                    on
                      ? "opacity-100"
                      : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
                    box.y < 0.04 &&
                      "top-auto bottom-[-1px] translate-y-full rounded-t-none rounded-b-[4px]",
                  )}
                >
                  {part.label}
                </span>
              </button>
            );
          })}
        </fieldset>
      </div>
    </figure>
  );
}
