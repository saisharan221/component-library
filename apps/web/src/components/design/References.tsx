// Real references, by pattern: the approved /sites screens agents get from find_references, with
// the reviewed notes and the measured specs. One reference leads at full size; the others sit
// beside it smaller, so the section reads as "study this, and these differ" rather than a row of
// equal cards. Each links to its full teardown on /sites.
import { patternLabel } from "@cc/core/sites";
import { chip, Icon } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { DesignReference } from "../../lib/sites.server.ts";
import { captureDate } from "../../lib/sites.ts";
import { tabKeys } from "../landing/mcp-ui.ts";
import { Palette } from "../sites/ScreenNotes.tsx";
import { RefMark, Shot, specLines } from "./refs.tsx";

function TeardownLink({ r }: { r: DesignReference }) {
  return (
    <Link
      to="/sites/$slug"
      params={{ slug: r.site.slug }}
      className="group inline-flex min-h-10 items-center gap-2 text-base font-medium text-fg"
    >
      <RefMark site={r.site} />
      {r.site.name}
      <span className="font-normal text-fg-muted">{r.title}</span>
      <Icon
        name="arrowRight"
        size={14}
        className="text-fg-muted transition-transform duration-200 group-hover:translate-x-0.5"
      />
    </Link>
  );
}

export function References({
  byPattern,
  total,
}: {
  byPattern: Record<string, DesignReference[]>;
  total: number;
}) {
  const patterns = Object.keys(byPattern).filter((p) => (byPattern[p]?.length ?? 0) > 0);
  const [active, setActive] = useState(patterns[0] ?? "");
  const refs = byPattern[active] ?? [];
  const [main, ...rest] = refs;

  return (
    <section className="frame py-16 md:py-24" aria-labelledby="refs-title">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end lg:gap-16">
        <h2 id="refs-title" className="section-title max-w-[16ch] text-fg">
          References from shipped products, measured
        </h2>
        <p className="max-w-xl text-lg leading-relaxed text-fg-muted">
          {total > 0 ? `${total} screens so far` : "Screens"}, including Grafana, Plausible and
          Stripe. Each has reviewed notes on why it works, and the type, spacing and radius read off
          the live page. The agent gets them by pattern and checks its build against them.
        </p>
      </div>

      {main ? (
        <>
          <div
            role="tablist"
            aria-label="Screen pattern"
            className="mt-12 flex flex-wrap gap-2"
            onKeyDown={(e) => tabKeys(e, patterns, active, setActive)}
          >
            {patterns.map((p) => {
              const selected = p === active;
              return (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  data-tab={p}
                  id={`refs-tab-${p}`}
                  aria-selected={selected}
                  aria-controls="refs-panel"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActive(p)}
                  className={chip(selected)}
                >
                  {patternLabel(p)}
                </button>
              );
            })}
          </div>

          <div
            id="refs-panel"
            role="tabpanel"
            aria-labelledby={`refs-tab-${active}`}
            className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-12"
          >
            <article className="min-w-0">
              <Shot r={main} />
              <div className="mt-4">
                <TeardownLink r={main} />
              </div>
              <ul className="mt-3 grid max-w-2xl grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2 lg:max-w-none">
                {main.why.slice(0, 4).map((note) => (
                  <li key={note} className="text-base leading-relaxed text-fg-muted">
                    {note}
                  </li>
                ))}
              </ul>
              {main.specs && (
                <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                  {specLines(main.specs).map(([k, v]) => (
                    <div key={k} className="min-w-0">
                      <dt className="text-meta text-fg-muted">{k}</dt>
                      <dd className="text-base text-fg tabular-nums">{v}</dd>
                    </div>
                  ))}
                  {main.specs.palette && (
                    <div className="col-span-full min-w-0">
                      <dt className="text-meta text-fg-muted">Colours</dt>
                      <dd className="mt-1">
                        <Palette palette={main.specs.palette} />
                      </dd>
                    </div>
                  )}
                </dl>
              )}
            </article>

            <ul className="flex min-w-0 flex-col gap-10">
              {rest.map((r) => (
                <li key={r.id} className="min-w-0">
                  <Shot r={r} />
                  <div className="mt-3">
                    <TeardownLink r={r} />
                  </div>
                  {r.why[0] && (
                    <p className="mt-1 max-w-2xl text-base leading-relaxed text-fg-muted">
                      {r.why[0]}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <p className="mt-10 max-w-xl text-meta leading-relaxed text-fg-muted">
            Captured from public pages ({captureDate(main.capturedAt)} for {main.site.name}) and
            credited to their products. Agents are told to study how a screen works, never to ship
            its screenshots, logos or brand.{" "}
            <Link
              to="/sites"
              className="text-fg underline decoration-line-strong underline-offset-4 hover:decoration-accent"
            >
              Every teardown
            </Link>
          </p>
        </>
      ) : (
        <p className="mt-10 text-base text-fg-muted">
          The references appear here once the site teardowns are published.{" "}
          <Link to="/sites" className="text-fg underline underline-offset-4">
            Browse sites
          </Link>
        </p>
      )}
    </section>
  );
}
