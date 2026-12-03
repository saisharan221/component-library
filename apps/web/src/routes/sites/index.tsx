import { typeLabel } from "@cc/core";
import { patternLabel, SCREEN_PATTERNS } from "@cc/core/sites";
import { button, chip, chipCount } from "@cc/ui";
import { createFileRoute, Link, type SearchSchemaInput } from "@tanstack/react-router";
import { useEffect, useMemo, useRef } from "react";
import { PairCard } from "../../components/sites/PairCard.tsx";
import { breadcrumbJsonLd, itemListJsonLd, jsonLdScript, seo } from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";
import { fetchSites } from "../../lib/sites.functions.ts";

interface SitesSearch {
  /** A component type: browse real parts of that type instead of products. */
  type?: string;
  /** A screen pattern: products with a reviewed screen of that kind. */
  pattern?: string;
}

const DESCRIPTION =
  "Real product UI, part by part: Grafana's time range picker, Plausible's range calendar and more, each next to the closest open-source component you can install, with what the product builds it with.";

export const Route = createFileRoute("/sites/")({
  validateSearch: (search: Record<string, unknown> & SearchSchemaInput): SitesSearch =>
    typeof search.type === "string" && /^[a-z0-9-]{1,40}$/.test(search.type)
      ? { type: search.type }
      : typeof search.pattern === "string" &&
          (SCREEN_PATTERNS as readonly string[]).includes(search.pattern)
        ? { pattern: search.pattern }
        : {},
  loader: () => fetchSites(),
  head: ({ loaderData }) => {
    const list = loaderData?.sites ?? [];
    return {
      ...seo({
        siteUrl: site.SITE_URL,
        siteName: site.SITE_NAME,
        title: "Sites: real product UI, part by part",
        description: DESCRIPTION,
        path: "/sites",
      }),
      scripts: [
        jsonLdScript(breadcrumbJsonLd(site.SITE_URL, [{ name: "Sites", path: "/sites" }])),
        ...(list.length
          ? [
              jsonLdScript(
                itemListJsonLd(
                  site.SITE_URL,
                  "Product UI, part by part",
                  list.map((s) => ({ name: s.name, path: `/sites/${s.slug}` })),
                ),
              ),
            ]
          : []),
      ],
    };
  },
  component: SitesIndex,
});

/** One row of filters; scrolls sideways when it doesn't fit, and keeps the active one in view. */
function TypeFilter({
  current,
  types,
  total,
  filtered = false,
}: {
  current?: string;
  types: { type: string; count: number }[];
  total: number;
  /** Another filter (a screen pattern) is on, so "All products" is not the current view. */
  filtered?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const rail = ref.current;
    const on = rail?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!rail || !on) return;
    rail.scrollLeft = on.offsetLeft - rail.clientWidth / 2 + on.offsetWidth / 2;
  }, [current]);
  return (
    <nav
      ref={ref}
      aria-label="Browse by"
      className="-mx-[var(--frame-x)] mt-8 flex gap-2 overflow-x-auto px-[var(--frame-x)] pb-1 [mask-image:linear-gradient(to_right,transparent,#000_var(--frame-x),#000_calc(100%-var(--frame-x)),transparent)] [scrollbar-width:none]"
    >
      <Link
        to="/sites"
        search={{}}
        replace
        resetScroll={false}
        aria-current={!current && !filtered ? "page" : undefined}
        className={chip(!current && !filtered)}
      >
        All products
        <span className={chipCount(!current && !filtered)}>{total}</span>
      </Link>
      {types.map((t) => {
        const on = t.type === current;
        return (
          <Link
            key={t.type}
            to="/sites"
            search={{ type: t.type }}
            replace
            resetScroll={false}
            aria-current={on ? "page" : undefined}
            className={chip(on)}
          >
            {typeLabel(t.type)}
            <span className={chipCount(on)}>{t.count}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Screen patterns with reviewed screens, as a second row: products by the kind of screen. */
function PatternFilter({
  current,
  patterns,
}: {
  current?: string;
  patterns: { pattern: string; count: number }[];
}) {
  if (!patterns.length) return null;
  return (
    <nav
      aria-label="Screens"
      className="-mx-[var(--frame-x)] mt-3 flex items-center gap-2 overflow-x-auto px-[var(--frame-x)] pb-1 [mask-image:linear-gradient(to_right,transparent,#000_var(--frame-x),#000_calc(100%-var(--frame-x)),transparent)] [scrollbar-width:none]"
    >
      <span className="shrink-0 pr-1 text-meta text-fg-subtle">Screens</span>
      {patterns.map((p) => {
        const on = p.pattern === current;
        return (
          <Link
            key={p.pattern}
            to="/sites"
            search={on ? {} : { pattern: p.pattern }}
            replace
            resetScroll={false}
            aria-current={on ? "page" : undefined}
            className={chip(on)}
          >
            {patternLabel(p.pattern)}
            <span className={chipCount(on)}>{p.count}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function SitesIndex() {
  const { sites, parts, dbConfigured } = Route.useLoaderData();
  const { type, pattern } = Route.useSearch();
  const patterns = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of sites) for (const p of s.patterns) counts.set(p, (counts.get(p) ?? 0) + 1);
    return SCREEN_PATTERNS.filter((p) => counts.has(p)).map((p) => ({
      pattern: p,
      count: counts.get(p) ?? 0,
    }));
  }, [sites]);
  const shownSites = pattern ? sites.filter((s) => s.patterns.includes(pattern)) : sites;

  const types = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of parts) counts.set(p.type, (counts.get(p.type) ?? 0) + 1);
    return [...counts]
      .map(([t, count]) => ({ type: t, count }))
      .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
  }, [parts]);
  const ofType = type ? parts.filter((p) => p.type === type) : [];

  return (
    <div className="frame pt-14 pb-16 lg:pt-10 [&_:focus-visible]:outline-fg">
      <h1 className="text-5xl leading-none font-medium tracking-[-0.045em] sm:text-6xl lg:text-4xl lg:tracking-[-0.035em]">
        Sites
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-fg-muted lg:mt-2 lg:text-ui">
        Real product UI, part by part, next to the open-source component that builds it.
      </p>

      {sites.length === 0 ? (
        <div className="hairline mt-12 flex flex-col items-start gap-4 rounded-stage p-8 sm:p-12">
          <h2 className="text-2xl font-semibold tracking-[-0.03em]">No sites published yet</h2>
          <p className="max-w-2xl text-fg-muted">
            {dbConfigured
              ? "Sites appear here once their screenshots and reviewed parts are published."
              : "This deployment has no database configured, so there are no sites to show."}
          </p>
          <Link to="/compare" className={button("secondary", "md")}>
            Compare components
          </Link>
        </div>
      ) : (
        <>
          <TypeFilter
            current={type}
            types={types}
            total={sites.length}
            filtered={Boolean(pattern)}
          />
          <PatternFilter current={pattern} patterns={patterns} />

          {type ? (
            ofType.length ? (
              <ul className="mt-8 grid gap-x-8 gap-y-14 md:grid-cols-2">
                {ofType.map((p, i) => (
                  <li key={`${p.site}/${p.key}`} className="min-w-0">
                    <PairCard part={p} title={p.siteName} eager={i < 2} />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-10 flex flex-col items-start gap-3">
                <p className="text-fg-muted">
                  No reviewed {typeLabel(type).toLowerCase()} parts yet.
                </p>
                <Link to="/sites" search={{}} className={button("secondary", "sm")}>
                  All products
                </Link>
              </div>
            )
          ) : (
            <ul className="mt-8 grid gap-x-8 gap-y-14 md:grid-cols-2">
              {shownSites.map((s, i) =>
                s.hero ? (
                  <li key={s.slug} className="min-w-0">
                    <PairCard
                      part={s.hero}
                      title={s.name}
                      aside={`${s.partCount} ${s.partCount === 1 ? "part" : "parts"}`}
                      eager={i < 2}
                    />
                  </li>
                ) : null,
              )}
            </ul>
          )}

          <p className="mt-20 max-w-2xl text-meta text-fg-subtle">
            Screenshots are of public pages only, credited and linked to each product, with personal
            details blurred. Every Confirmed or Likely claim links to its source. Products can ask
            for removal through{" "}
            <Link to="/submit" className="underline decoration-line-strong underline-offset-4">
              Submit
            </Link>
            .
          </p>
        </>
      )}
    </div>
  );
}
