import { groupTypes, LEAD_TYPES, TYPE_GROUPS, typeLabel } from "@cc/core";
import { chip, chipCount, Icon } from "@cc/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { fetchCompareSets } from "../../lib/catalog.functions.ts";
import { itemListJsonLd, jsonLdScript, seo } from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";

export const Route = createFileRoute("/compare/")({
  loader: () => fetchCompareSets(),
  head: ({ loaderData }) => {
    const sets = loaderData?.sets ?? [];
    return {
      ...seo({
        siteUrl: site.SITE_URL,
        siteName: site.SITE_NAME,
        title: "Compare components",
        description:
          "Pick a component type to compare live previews across open-source UI libraries.",
        path: "/compare",
      }),
      scripts: sets.length
        ? [
            jsonLdScript(
              itemListJsonLd(
                site.SITE_URL,
                "Component comparisons",
                sets.map((s) => ({
                  name: s.label,
                  path: `/compare/${encodeURIComponent(s.type)}`,
                })),
              ),
            ),
          ]
        : [],
    };
  },
  component: CompareIndex,
});

function CompareIndex() {
  const { sets } = Route.useLoaderData();
  const groups = groupTypes(sets);
  const lead = LEAD_TYPES.map((type) => sets.find((s) => s.type === type)).filter(
    (s): s is (typeof sets)[number] => Boolean(s),
  );

  return (
    <div className="frame pt-14 pb-10">
      <p className="meta-label">Compare</p>
      <h1 className="mt-3 text-5xl leading-none font-medium tracking-[-0.045em] sm:text-6xl">
        Compare components
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-fg-muted">
        One component type, every library, live and side by side.
      </p>

      {sets.length === 0 ? (
        <section className="mt-12 space-y-10">
          <div className="hairline rounded-stage p-8">
            <h2 className="text-xl font-semibold tracking-[-0.025em]">
              No comparisons published yet
            </h2>
            <p className="mt-2 max-w-2xl text-fg-muted">
              Comparisons appear here once previews are built and loaded into the database. These
              are the types we compare:
            </p>
          </div>
          {TYPE_GROUPS.map((group) => (
            <div key={group.id}>
              <h2 className="meta-label mb-3">{group.label}</h2>
              <div className="flex flex-wrap gap-2.5">
                {group.types.map((type) => (
                  <Link key={type} to="/compare/$type" params={{ type }} className={chip(false)}>
                    {typeLabel(type)}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </section>
      ) : (
        <>
          {lead.length > 0 && (
            <section className="mt-12" aria-labelledby="lead">
              <h2 id="lead" className="meta-label mb-4">
                Most compared
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {lead.map((s) => (
                  <li key={s.type}>
                    <Link
                      to="/compare/$type"
                      params={{ type: s.type }}
                      className="group flex h-full flex-col justify-between gap-6 rounded-card bg-surface p-5 shadow-tile transition-colors hover:bg-surface-2"
                    >
                      <span className="text-xl font-medium tracking-[-0.03em]">{s.label}</span>
                      <span className="flex items-center justify-between text-meta text-fg-subtle">
                        <span className="tabular-nums">{s.libraryCount} libraries</span>
                        <Icon
                          name="arrowRight"
                          size={15}
                          className="transition-transform group-hover:translate-x-0.5"
                        />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="mt-16 space-y-12">
            {groups.map(({ group, items }) => (
              <section key={group.id} aria-labelledby={`group-${group.id}`}>
                <h2
                  id={`group-${group.id}`}
                  className="mb-4 text-xl font-semibold tracking-[-0.025em]"
                >
                  {group.label}
                </h2>
                <div className="flex flex-wrap gap-2.5">
                  {items.map((s) => (
                    <Link
                      key={s.type}
                      to="/compare/$type"
                      params={{ type: s.type }}
                      className={chip(false)}
                    >
                      {s.label}
                      <span className={chipCount(false)}>{s.libraryCount}</span>
                    </Link>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
