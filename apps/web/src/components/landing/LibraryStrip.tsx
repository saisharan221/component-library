// "Previews from": two rows of real library marks that drift apart as the page scrolls (a CSS view
// timeline, so it moves only with the reader and never loops). Static where unsupported.
import { cn } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { useReveal } from "../../lib/reveal.ts";
import { initials, safeImage } from "./primitives.tsx";
import type { StripLibrary } from "./types.ts";

export interface LibraryStripProps {
  libraries: StripLibrary[];
  /** Most marks shown across both rows. */
  max?: number;
}

export function LibraryStrip({ libraries, max = 40 }: LibraryStripProps) {
  const ref = useReveal<HTMLElement>();
  const list = libraries.slice(0, max);
  if (list.length === 0) return null;
  const rows = [list.filter((_, i) => i % 2 === 0), list.filter((_, i) => i % 2 === 1)].filter(
    (r) => r.length > 0,
  );
  return (
    <section ref={ref} className="relative pt-12 pb-4 md:pt-16" aria-labelledby="strip-title">
      <h2 id="strip-title" className="meta-label text-center" data-reveal="fade">
        Previews from
      </h2>
      <div
        className="strip-mask mx-auto mt-9 max-w-[120rem] space-y-4 overflow-hidden"
        data-reveal=""
        data-reveal-delay="0.1"
      >
        {rows.map((row, r) => (
          <ul
            key={r}
            className={cn("strip-row flex w-max items-center gap-3", r === 1 && "strip-row-b")}
          >
            {row.map((l) => {
              const logo = safeImage(l.logo);
              return (
                <li key={l.slug}>
                  <Link
                    to="/libraries/$slug"
                    params={{ slug: l.slug }}
                    className="flex h-12 items-center gap-3 rounded-full bg-surface pr-5 pl-2 text-sm font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
                  >
                    {logo ? (
                      <img
                        src={logo}
                        alt=""
                        width={32}
                        height={32}
                        loading="lazy"
                        decoding="async"
                        className="size-8 rounded-full bg-surface-2 object-cover"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="flex size-8 items-center justify-center rounded-full bg-surface-2 font-mono text-2xs text-fg-muted"
                      >
                        {initials(l.name)}
                      </span>
                    )}
                    {l.name}
                  </Link>
                </li>
              );
            })}
          </ul>
        ))}
      </div>
    </section>
  );
}
