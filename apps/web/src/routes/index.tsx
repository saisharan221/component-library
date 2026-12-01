import { compactNumber, LEAD_TYPES, typeLabel } from "@cc/core";
import { button, chip, cn, Icon } from "@cc/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CompareGrid, LibMark } from "../components/CompareGrid.tsx";
import { fetchOverview } from "../lib/catalog.functions.ts";
import { seo } from "../lib/seo.ts";
import { site } from "../lib/site.ts";

export const Route = createFileRoute("/")({
  loader: () => fetchOverview(),
  head: () =>
    seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: site.SITE_NAME,
      description: site.SITE_TAGLINE,
    }),
  component: Home,
});

const STEPS = [
  { title: "Index the registries", code: "bun run registry:ingest" },
  { title: "Build live previews", code: "bun run previews:build" },
  { title: "Point the app at Postgres", code: "DATABASE_URL=postgres://…" },
] as const;

function Home() {
  const { stats, dbConfigured } = Route.useLoaderData();
  const hasData = stats.previews > 0 || stats.libraries > 0;
  const statCells = [
    { value: stats.libraries, label: "Libraries indexed" },
    { value: stats.items, label: "Registry items" },
    { value: stats.previews, label: "Live previews" },
    { value: stats.compareSets, label: "Comparisons" },
  ];
  const quickTypes = stats.featuredSets.length
    ? stats.featuredSets.map((s) => ({ type: s.type, label: s.label, count: s.libraryCount }))
    : LEAD_TYPES.map((type) => ({ type, label: typeLabel(type), count: 0 }));

  return (
    <>
      <section className="relative isolate overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-40 -z-10 h-[34rem] opacity-70 blur-3xl"
          style={{
            background:
              "radial-gradient(60% 55% at 50% 0%, var(--sky-a) 0%, var(--sky-b) 38%, transparent 72%)",
          }}
        />
        <div className="frame pt-20 pb-16 sm:pt-28">
          <p className="meta-label">Open-source UI, side by side</p>
          <h1 className="mt-5 max-w-4xl text-5xl leading-[0.98] font-medium tracking-[-0.05em] sm:text-7xl">
            Every component, compared live before you install it.
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-fg-muted">
            Pick a component type and see it from every library at once: real previews running their
            own source, with licence, install command and measured facts next to each.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link to="/compare" className={button("accent", "xl")}>
              Start comparing
              <Icon name="arrowRight" size={18} />
            </Link>
            <Link to="/libraries" className={button("secondary", "xl")}>
              Browse libraries
            </Link>
          </div>
          <dl className="mt-14 grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
            {statCells.map((s) => (
              <div
                key={s.label}
                className="flex flex-col rounded-card bg-surface/80 p-5 shadow-tile"
              >
                <dt className="meta-label order-2 mt-2">{s.label}</dt>
                <dd className="order-1 text-3xl leading-none font-medium tracking-tight tabular-nums">
                  {compactNumber(s.value)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="frame" aria-label="Live comparison">
        {stats.stage ? (
          <div className="rounded-stage bg-bg-raised p-4 shadow-tile sm:p-6">
            <CompareGrid
              entries={stats.stage.entries}
              typeLabel={stats.stage.label}
              variant="stage"
              stageTitle={stats.stage.label}
              stageCount={stats.stage.libraryCount}
              fullHref={{ type: stats.stage.type }}
            />
          </div>
        ) : (
          <div className="hairline rounded-stage p-8 sm:p-12">
            <h2 className="text-2xl font-semibold tracking-[-0.03em]">
              {hasData ? "No live previews yet" : "The catalog is empty"}
            </h2>
            <p className="mt-2 max-w-2xl text-fg-muted">
              {dbConfigured
                ? "The database is connected but no previews have been published. Run the pipeline to fill it:"
                : "No database is configured for this deployment, so there's nothing to compare yet. To see live comparisons:"}
            </p>
            <ol className="mt-8 grid gap-3 md:grid-cols-3">
              {STEPS.map((step, i) => (
                <li key={step.title} className="rounded-card bg-surface p-5">
                  <span className="font-mono text-2xs text-fg-subtle">0{i + 1}</span>
                  <p className="mt-2 text-ui font-medium">{step.title}</p>
                  <code className="mt-3 block truncate rounded-full bg-surface-2 px-3 py-1.5 font-mono text-xs text-fg-muted">
                    {step.code}
                  </code>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      <section className="frame mt-24" aria-labelledby="popular">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="popular" className="section-title">
            Most compared
          </h2>
          <Link to="/compare" className={button("ghost", "md")}>
            All comparisons
            <Icon name="arrowRight" size={15} />
          </Link>
        </div>
        <div className="mt-8 flex flex-wrap gap-2.5">
          {quickTypes.map((t) => (
            <Link
              key={t.type}
              to="/compare/$type"
              params={{ type: t.type }}
              className={chip(false)}
            >
              {t.label}
              {t.count > 0 && <span className="font-mono text-2xs text-fg-subtle">{t.count}</span>}
            </Link>
          ))}
        </div>
      </section>

      {stats.featuredLibraries.length > 0 && (
        <section className="frame mt-24" aria-labelledby="libraries">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="libraries" className="section-title">
              Featured libraries
            </h2>
            <Link to="/libraries" className={button("ghost", "md")}>
              All libraries
              <Icon name="arrowRight" size={15} />
            </Link>
          </div>
          <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {stats.featuredLibraries.map((lib) => (
              <li key={lib.slug}>
                <Link
                  to="/libraries/$slug"
                  params={{ slug: lib.slug }}
                  className={cn(
                    "flex h-full items-center gap-3 rounded-card bg-surface p-4 shadow-tile transition-colors hover:bg-surface-2",
                  )}
                >
                  <LibMark name={lib.name} logo={lib.logo} />
                  <span className="min-w-0">
                    <span className="block truncate text-ui font-medium">{lib.name}</span>
                    <span className="block truncate text-meta text-fg-subtle">
                      {lib.previewCount ? `${lib.previewCount} previews` : lib.adapterLabel} ·{" "}
                      {lib.licence}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="frame mt-24">
        <div className="flex flex-col items-start gap-5 rounded-stage bg-surface p-8 sm:flex-row sm:items-center sm:p-10">
          <div className="flex-1">
            <h2 className="text-2xl font-semibold tracking-[-0.03em]">Maintain a library?</h2>
            <p className="mt-2 max-w-xl text-fg-muted">
              Submit it for indexing, claim its page, or opt out. Every copy of your code carries
              your name, licence and source.
            </p>
          </div>
          <Link to="/submit" className={button("primary", "lg")}>
            Submit a library
          </Link>
        </div>
      </section>
    </>
  );
}
