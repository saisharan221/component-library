import { typeLabel } from "@cc/core";
import { button, buttonRow, chip, chipCount, Icon } from "@cc/ui";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { Breadcrumbs, crumbLink, ShowMore, useProgressive } from "../../components/CompareGrid.tsx";
import { PreviewCard } from "../../components/PreviewCard.tsx";
import { fetchComponentTypePage } from "../../lib/catalog.functions.ts";
import { breadcrumbJsonLd, encodePathSegment, jsonLdScript, seo } from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";

const TYPE_PATTERN = /^[a-z0-9-]{1,80}$/;

export const Route = createFileRoute("/components/$type")({
  loader: async ({ params }) => {
    if (!TYPE_PATTERN.test(params.type) || params.type === "other") throw notFound();
    const result = await fetchComponentTypePage({ data: { type: params.type } });
    // Only a configured catalog can say a type has nothing in it.
    if (result.dbConfigured && !result.page) throw notFound();
    return result;
  },
  head: ({ params, loaderData }) => {
    const page = loaderData?.page;
    const label = page?.label ?? typeLabel(params.type);
    const path = `/components/${encodePathSegment(params.type)}`;
    const head = seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: `${label} components`,
      description: page
        ? `${page.previewCount} ${label.toLowerCase()} components from ${page.libraryCount} libraries, live, with install commands and licences.`
        : `${label} components from open-source UI libraries, live.`,
      path,
    });
    return {
      ...head,
      // Thin pages stay out of the index until there's enough to compare.
      meta: [
        ...head.meta,
        ...(!page || page.previewCount < 3 ? [{ name: "robots", content: "noindex" }] : []),
      ],
      scripts: [
        jsonLdScript(
          breadcrumbJsonLd(site.SITE_URL, [
            { name: "Components", path: "/components" },
            { name: label, path },
          ]),
        ),
      ],
    };
  },
  component: ComponentTypePage,
});

function ComponentTypePage() {
  const { type } = Route.useParams();
  const { page } = Route.useLoaderData();
  const [adapter, setAdapter] = useState<string>("all");
  const pages = useProgressive(`${type}|${adapter}`);
  const label = page?.label ?? typeLabel(type);

  if (!page) {
    return (
      <div className="frame pt-12 lg:pt-10">
        <Breadcrumb label={label} />
        <p className="meta-label lg:hidden">Component category</p>
        <h1 className="mt-3 text-4xl font-medium tracking-[-0.04em] sm:text-5xl lg:mt-0">
          {label}
        </h1>
        <div className="hairline mt-10 rounded-stage p-8">
          <h2 className="text-xl font-semibold tracking-[-0.025em]">No previews yet</h2>
          <p className="mt-2 max-w-2xl text-fg-muted">
            {label} previews appear here once they're built and loaded into the database.
          </p>
        </div>
      </div>
    );
  }

  const activeAdapter =
    adapter !== "all" && page.adapters.some((a) => a.adapter === adapter) ? adapter : "all";
  const shown =
    activeAdapter === "all"
      ? page.entries
      : page.entries.filter((e) => e.adapter === activeAdapter);
  const primitives = page.primitives.slice(0, 4);

  return (
    <>
      <div className="frame pt-12 lg:pt-10">
        <Breadcrumb label={label} />
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="min-w-0">
            <p className="meta-label lg:hidden">Component category</p>
            <h1 className="mt-3 text-4xl font-medium tracking-[-0.04em] sm:text-5xl lg:mt-0">
              {label}
            </h1>
            <p className="mt-3 max-w-xl text-ui text-fg-muted lg:hidden">
              Every live {label.toLowerCase()} preview in the catalog
              {page.compareCount > 0 ? (
                <>
                  {" "}
                  — or{" "}
                  <Link
                    to="/compare/$type"
                    params={{ type: page.type }}
                    className="text-fg underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-accent"
                  >
                    line them up side by side
                  </Link>
                  .
                </>
              ) : (
                "."
              )}
            </p>
            <p className="mt-3 flex flex-wrap gap-x-5 text-sm text-fg-subtle">
              <span>
                <span className="text-fg tabular-nums">{page.previewCount}</span> live previews
              </span>
              <span>
                <span className="text-fg tabular-nums">{page.libraryCount}</span> libraries
              </span>
            </p>
          </div>
          {page.compareCount > 0 && (
            <div className={buttonRow}>
              <Link
                to="/compare/$type"
                params={{ type: page.type }}
                className={button("accent", "lg", "lg:h-10 lg:px-[1.125rem] lg:text-sm")}
                data-tip="Side by side, live"
              >
                <Icon name="expand" size={16} />
                Compare {page.compareCount}
              </Link>
            </div>
          )}
        </div>
        {page.adapters.length > 1 && (
          <fieldset className="m-0 mt-8 flex flex-wrap gap-2 border-0 p-0">
            <legend className="sr-only">Filter by source</legend>
            <button
              type="button"
              aria-pressed={activeAdapter === "all"}
              className={chip(activeAdapter === "all")}
              onClick={() => setAdapter("all")}
            >
              All
              <span className={chipCount(activeAdapter === "all")}>{page.entries.length}</span>
            </button>
            {page.adapters.map((a) => (
              <button
                key={a.adapter}
                type="button"
                aria-pressed={activeAdapter === a.adapter}
                className={chip(activeAdapter === a.adapter)}
                onClick={() => setAdapter(a.adapter)}
              >
                {a.label}
                <span className={chipCount(activeAdapter === a.adapter)}>{a.count}</span>
              </button>
            ))}
          </fieldset>
        )}
      </div>

      <div className="frame mt-10 grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {shown.slice(0, pages.limit).map((e, i) => (
          <div
            key={e.id}
            className="min-w-0 [contain-intrinsic-size:auto_280px] [content-visibility:auto]"
          >
            <PreviewCard entry={e} eager={i < 8} />
          </div>
        ))}
      </div>
      <div className="frame">
        <ShowMore
          shown={Math.min(pages.limit, shown.length)}
          total={shown.length}
          noun="previews"
          onMore={pages.more}
          onAll={pages.all}
        />
      </div>
      {page.previewCount > page.entries.length && (
        <p className="frame mt-10 text-meta text-fg-subtle">
          Showing the top {page.entries.length} of {page.previewCount}.{" "}
          {page.compareCount > 0 ? "The compare page lines them up side by side." : null}
        </p>
      )}

      <section className="frame mt-28 max-w-3xl text-sm leading-relaxed text-fg-muted">
        <h2 className="mb-3 text-lg font-semibold tracking-[-0.02em] text-fg">
          About {label.toLowerCase()} components
        </h2>
        <p>
          {page.previewCount} {label.toLowerCase()} components from {page.libraryCount} libraries,
          each rendered from its own source in its default styling.
          {primitives.length
            ? ` ${primitives.map((p) => `${p.count} build on ${p.name}`).join(", ")}.`
            : ""}{" "}
          {page.compareCount > 0 && (
            <>
              See them{" "}
              <Link
                to="/compare/$type"
                params={{ type: page.type }}
                className="text-fg underline decoration-line-strong underline-offset-4 hover:decoration-accent"
              >
                side by side on the compare page
              </Link>
              .
            </>
          )}
        </p>
      </section>
    </>
  );
}

function Breadcrumb({ label }: { label: string }) {
  return (
    <Breadcrumbs
      className="mb-8 lg:hidden"
      trail={[
        <Link key="components" to="/components" className={crumbLink}>
          Components
        </Link>,
      ]}
      current={label}
    />
  );
}
