import { SITE_CATEGORIES, type SiteCategory, siteCategoryLabel } from "@cc/core/sites";
import { button, chip, chipCount } from "@cc/ui";
import { createFileRoute, Link, type SearchSchemaInput } from "@tanstack/react-router";
import { useMemo } from "react";
import { SiteCard } from "../../components/sites/SiteCard.tsx";
import { breadcrumbJsonLd, itemListJsonLd, jsonLdScript, seo } from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";
import { fetchSites } from "../../lib/sites.functions.ts";

interface SitesSearch {
  category?: SiteCategory;
  /** Only open-source alternatives to proprietary products. */
  oss?: boolean;
}

const DESCRIPTION =
  "Real product UI taken apart: Grafana, GitLab, Plausible and more, each part outlined with the closest installable components and what the product builds it with.";

export const Route = createFileRoute("/sites/")({
  validateSearch: (search: Record<string, unknown> & SearchSchemaInput): SitesSearch => {
    const category = (SITE_CATEGORIES as readonly string[]).includes(String(search.category))
      ? (search.category as SiteCategory)
      : undefined;
    const oss = search.oss === true || search.oss === "true";
    return { ...(category ? { category } : {}), ...(oss ? { oss: true } : {}) };
  },
  loader: () => fetchSites(),
  head: ({ loaderData }) => {
    const list = loaderData?.sites ?? [];
    return {
      ...seo({
        siteUrl: site.SITE_URL,
        siteName: site.SITE_NAME,
        title: "Sites: real product UI, taken apart",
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
                  "Product UI teardowns",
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

function SitesIndex() {
  const { sites, dbConfigured } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const setSearch = (patch: Partial<SitesSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true, resetScroll: false });

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of sites) counts.set(s.category, (counts.get(s.category) ?? 0) + 1);
    return SITE_CATEGORIES.filter((c) => counts.get(c)).map((c) => ({
      value: c,
      label: siteCategoryLabel(c),
      count: counts.get(c) ?? 0,
    }));
  }, [sites]);
  const ossCount = sites.filter((s) => s.ossAlternativeTo).length;
  const shown = sites.filter(
    (s) =>
      (!search.category || s.category === search.category) &&
      (!search.oss || Boolean(s.ossAlternativeTo)),
  );
  const parts = sites.reduce((n, s) => n + s.partCount, 0);

  return (
    <div className="frame pt-14 pb-16 lg:pt-10">
      <h1 className="text-5xl leading-none font-medium tracking-[-0.045em] sm:text-6xl lg:text-4xl lg:tracking-[-0.035em]">
        Sites
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-fg-muted lg:mt-2 lg:text-ui">
        {sites.length
          ? `Great product UI, taken apart. ${parts} parts across ${sites.length} products, each with the open-source components to build it yourself.`
          : "Great product UI, taken apart, with the open-source components to build it yourself."}
      </p>

      {sites.length === 0 ? (
        <div className="hairline mt-12 flex flex-col items-start gap-4 rounded-stage p-8 sm:p-12">
          <h2 className="text-2xl font-semibold tracking-[-0.03em]">No teardowns published yet</h2>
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
          <fieldset
            aria-label="Filter sites"
            className="-mx-[var(--frame-x)] mt-10 flex gap-2 overflow-x-auto px-[var(--frame-x)] [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
          >
            <button
              type="button"
              aria-pressed={!search.category}
              className={chip(!search.category)}
              onClick={() => setSearch({ category: undefined })}
            >
              All
              <span className={chipCount(!search.category)}>{sites.length}</span>
            </button>
            {categories.map((c) => {
              const on = search.category === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  aria-pressed={on}
                  className={chip(on)}
                  onClick={() => setSearch({ category: on ? undefined : c.value })}
                >
                  {c.label}
                  <span className={chipCount(on)}>{c.count}</span>
                </button>
              );
            })}
            {ossCount > 0 && (
              <button
                type="button"
                aria-pressed={Boolean(search.oss)}
                title="Open-source products that replace a proprietary one"
                className={chip(Boolean(search.oss), "sm:ml-auto")}
                onClick={() => setSearch({ oss: search.oss ? undefined : true })}
              >
                Open-source alternatives
                <span className={chipCount(Boolean(search.oss))}>{ossCount}</span>
              </button>
            )}
          </fieldset>

          {shown.length === 0 ? (
            <div className="mt-10 flex flex-col items-start gap-3">
              <p className="text-fg-muted">No sites match these filters.</p>
              <button
                type="button"
                className={button("secondary", "sm")}
                onClick={() => setSearch({ category: undefined, oss: undefined })}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <ul className="mt-8 grid gap-x-6 gap-y-12 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map((s, i) => (
                <li key={s.slug} className="min-w-0">
                  <SiteCard site={s} eager={i < 3} />
                </li>
              ))}
            </ul>
          )}

          <p className="mt-16 max-w-2xl text-meta text-fg-subtle">
            Screenshots are of public pages only, cropped and credited to each product, with
            personal details blurred. Every Confirmed or Likely claim links to its source. Products
            can ask for removal through{" "}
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
