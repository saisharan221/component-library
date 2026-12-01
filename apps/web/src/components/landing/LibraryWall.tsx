// The libraries: real marks and names, each a way in. A light follows the pointer across the wall,
// lifting the marks it passes; counts show on hover.
import { button, Icon } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useReveal } from "../../lib/reveal.ts";
import { initials, SplitText, safeImage } from "./primitives.tsx";
import type { StripLibrary } from "./types.ts";

export interface LibraryWallProps {
  libraries: StripLibrary[];
  /** Libraries in the directory, for "All N". */
  total: number;
  max?: number;
}

export function LibraryWall({ libraries, total, max = 24 }: LibraryWallProps) {
  const ref = useReveal<HTMLElement>();
  const wallRef = useRef<HTMLUListElement>(null);
  const list = libraries.slice(0, max);

  // Each cell gets the pointer position in its own coordinates, so one light spans the whole wall.
  useEffect(() => {
    const wall = wallRef.current;
    if (!wall || !window.matchMedia("(hover: hover)").matches) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        for (const c of wall.querySelectorAll<HTMLElement>(".wall-cell")) {
          const r = c.getBoundingClientRect();
          c.style.setProperty("--lx", `${e.clientX - r.left}px`);
          c.style.setProperty("--ly", `${e.clientY - r.top}px`);
        }
      });
    };
    wall.addEventListener("pointermove", onMove);
    return () => {
      cancelAnimationFrame(raf);
      wall.removeEventListener("pointermove", onMove);
    };
  }, []);

  if (list.length === 0) return null;
  return (
    <section ref={ref} className="frame py-16 md:py-24" aria-labelledby="wall-title">
      <div className="mb-12 flex flex-wrap items-end justify-between gap-6">
        <SplitText id="wall-title" className="section-title" lines={["The libraries."]} />
        <Link to="/libraries" className={button("ghost", "md", "max-sm:-ml-4.5 sm:-mr-4.5")}>
          All {Math.max(total, list.length).toLocaleString("en")}
          <Icon name="arrowRight" size={15} />
        </Link>
      </div>
      <ul
        ref={wallRef}
        className="wall relative grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
        data-stagger=""
      >
        {list.map((l) => {
          const logo = safeImage(l.logo);
          return (
            <li key={l.slug} className="max-sm:nth-[n+13]:hidden">
              <Link
                to="/libraries/$slug"
                params={{ slug: l.slug }}
                className="wall-cell group flex h-20 items-center gap-3 rounded-tile bg-surface px-4 transition-colors duration-200 hover:bg-surface-2"
              >
                {logo ? (
                  <img
                    src={logo}
                    alt=""
                    width={36}
                    height={36}
                    loading="lazy"
                    decoding="async"
                    className="size-9 shrink-0 rounded-item bg-surface-2 object-cover transition-transform duration-300 ease-[var(--ease-bounce)] group-hover:scale-110"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex size-9 shrink-0 items-center justify-center rounded-item bg-surface-2 font-mono text-2xs font-semibold text-fg-muted"
                  >
                    {initials(l.name)}
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-fg">{l.name}</span>
                  <span className="wall-meta block font-mono text-2xs text-fg-subtle">
                    {l.previews > 0 ? `${l.previews.toLocaleString("en")} live` : "Indexed"}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
