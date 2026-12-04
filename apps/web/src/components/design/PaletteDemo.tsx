// One With Kesai build, switched between palettes live. The build keeps its colours in tokens, so a
// palette is a token swap: layout, type and content stay the same.
import { chip } from "@cc/ui";
import { useState } from "react";
import { PALETTE_DEMO } from "../../content/design-bench.ts";
import { LiveBuild } from "./LiveBuild.tsx";

type PaletteId = (typeof PALETTE_DEMO.palettes)[number]["id"];

export function PaletteDemo() {
  const [palette, setPalette] = useState<PaletteId>("tangerine");
  return (
    <section
      id="palettes"
      className="frame scroll-mt-24 py-20 md:py-28"
      aria-labelledby="palettes-title"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
        <div className="min-w-0">
          <h2 id="palettes-title" className="section-title max-w-[18ch] text-fg">
            One build, any palette
          </h2>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-fg-muted">
            Colour lives in tokens, so the same screen takes a new palette without touching its
            layout.
          </p>
        </div>
        <fieldset className="flex flex-wrap gap-2">
          <legend className="sr-only">Palette</legend>
          {PALETTE_DEMO.palettes.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={p.id === palette}
              onClick={() => setPalette(p.id)}
              className={chip(p.id === palette)}
            >
              <svg viewBox="0 0 10 10" aria-hidden="true" className="size-2.5 shrink-0">
                <circle
                  cx="5"
                  cy="5"
                  r="4.5"
                  fill={p.swatch}
                  stroke="currentColor"
                  strokeOpacity="0.25"
                />
              </svg>
              {p.label}
            </button>
          ))}
        </fieldset>
      </div>
      <figure className="mt-10">
        <div className="relative aspect-[390/844] overflow-hidden rounded-tile bg-white shadow-lift sm:aspect-[1440/900]">
          <LiveBuild
            src={PALETTE_DEMO.src}
            poster={PALETTE_DEMO.poster}
            title="Support dashboard With Kesai, in the chosen palette"
            active
            palette={palette}
          />
        </div>
        <figcaption className="mt-4 text-meta text-fg-muted">
          The soft dashboard from playbook v3.5. We swapped only its colour tokens; the agent built
          it in periwinkle.
        </figcaption>
      </figure>
    </section>
  );
}
