// The tells teaser on /design: the four tells people recognise first, one of them drawn live as
// the AI default and as the fix, and the way into the full catalogue on /design/tells. The list
// and its examples are the catalogue's own (@cc/core TELLS, components/tells), so nothing drifts.
import { TELLS } from "@cc/core/design-playbook";
import { button, Icon } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { EXAMPLES } from "../tells/examples/index.ts";
import { firstSentence, TELLS_PATH, tellAnchor } from "../tells/groups.ts";
import { SpecimenPair } from "../tells/Specimen.tsx";

/** The most recognisable tells, in the order people point them out. */
const TOP = ["dots", "accent-stripe", "eyebrow", "icon-tiles"] as const;
const top = TOP.map((id) => TELLS.find((t) => t.id === id)).filter((t) => t !== undefined);
const shown = top[0];
const example = shown ? EXAMPLES[shown.id] : undefined;

export function Tells() {
  // Links shared before the catalogue had its own page (/design#tell-dots) still land on the tell.
  useEffect(() => {
    if (/^#tell-[a-z-]+$/.test(location.hash)) location.replace(`${TELLS_PATH}${location.hash}`);
  }, []);
  return (
    <section id="tells" className="frame scroll-mt-24 py-20 md:py-28" aria-labelledby="tells-title">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end lg:gap-16">
        <h2 id="tells-title" className="section-title max-w-[14ch] text-fg">
          {TELLS.length} tells it checks for
        </h2>
        <p className="max-w-md text-lg leading-relaxed text-fg-muted">
          Each one has a live example of the AI default and the fix. Agents get the same list.
        </p>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
        <div className="flex min-w-0 flex-col gap-6">
          <ul className="flex flex-col gap-1">
            {top.map((t) => (
              <li key={t.id}>
                <Link
                  to={TELLS_PATH}
                  hash={tellAnchor(t.id)}
                  className="flex items-start gap-3 rounded-item px-4 py-3 transition-colors duration-150 hover:bg-surface"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-medium text-fg">{t.name}</span>
                    <span className="mt-1 block text-meta leading-relaxed text-fg-muted">
                      {firstSentence(t.instead)}
                    </span>
                  </span>
                  <Icon name="chevronRight" size={16} className="mt-1 shrink-0 text-fg-muted" />
                </Link>
              </li>
            ))}
          </ul>
          <div className="px-4">
            <Link to={TELLS_PATH} className={button("primary", "md")}>
              See all {TELLS.length}
            </Link>
          </div>
        </div>

        {shown && example && (
          <SpecimenPair name={shown.name} slop={example.slop} fixed={example.fixed} />
        )}
      </div>
    </section>
  );
}
