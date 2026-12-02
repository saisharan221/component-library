// The product, live: one component from different libraries side by side, on a panel of blue fluid
// light, as frosted glass. Heading on the page, the board on the media. With nothing published yet,
// the panel holds a short callout into the library directory instead.
import type { CompareEntry } from "@cc/core";
import { button, Icon } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { useReveal } from "../../lib/reveal.ts";
import { CompareGrid } from "../CompareGrid.tsx";
import { SplitText } from "./primitives.tsx";

export interface BoardStageProps {
  entries: CompareEntry[];
  /** Compare set type shown (e.g. "date-picker"). */
  type: string;
  label: string;
  /** Libraries in the full comparison. */
  total: number;
}

export function BoardStage({ entries, type, label, total }: BoardStageProps) {
  const ref = useReveal<HTMLElement>();
  const live = entries.length > 0;
  return (
    <section ref={ref} className="frame py-16 md:py-24" aria-labelledby="board-title">
      <div className="mb-12 grid gap-6 lg:grid-cols-2 lg:items-end">
        <SplitText
          id="board-title"
          className="section-title"
          lines={["Same component.", "Different libraries."]}
        />
        <p
          className="max-w-md text-lg leading-relaxed text-fg-muted lg:justify-self-end"
          data-reveal=""
          data-reveal-delay="0.2"
        >
          Open them all at once and use each one live, in its own sandbox. Phone and dark mode, one
          click.
        </p>
      </div>
      <div className="board-media theme-dark" data-reveal="lead">
        <img
          src="/media/fluid-1.webp"
          alt=""
          loading="lazy"
          decoding="async"
          width={1600}
          height={1000}
          className="board-fluid"
        />
        <div className="board-glass">
          {live ? (
            <CompareGrid
              entries={entries}
              typeLabel={label}
              variant="stage"
              stageTitle={label}
              stageCount={total}
              fullHref={{ type }}
            />
          ) : (
            <div className="board-empty">
              <div className="max-w-lg">
                <p className="meta-label">Live board</p>
                <p className="mt-2 text-2xl font-medium tracking-[-0.03em] text-fg">
                  Live previews are on their way.
                </p>
                <p className="mt-2 text-ui text-fg-muted">
                  The board fills itself once previews are published. Meanwhile, browse every
                  indexed library and its components.
                </p>
              </div>
              <Link to="/libraries" className={button("primary", "lg")}>
                Browse libraries
                <Icon name="arrowRight" size={16} />
              </Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
