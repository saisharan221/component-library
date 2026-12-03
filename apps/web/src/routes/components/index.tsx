// Browse hub: component types grouped the way people look for them, most-searched first, each a
// visual collage of real previews. The group chip for the section in view stays lit.
import { groupTypes, TYPE_GROUPS, typeLabel } from "@cc/core";
import { button, chip, chipCount, Icon } from "@cc/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { TypeCard } from "../../components/TypeCard.tsx";
import { fetchComponentTypes } from "../../lib/catalog.functions.ts";
import {
  breadcrumbJsonLd,
  encodePathSegment,
  itemListJsonLd,
  jsonLdScript,
  seo,
} from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";

export const Route = createFileRoute("/components/")({
  loader: () => fetchComponentTypes(),
  head: ({ loaderData }) => {
    const types = loaderData?.types ?? [];
    const previews = types.reduce((n, t) => n + t.previewCount, 0);
    return {
      ...seo({
        siteUrl: site.SITE_URL,
        siteName: site.SITE_NAME,
        title: "Components",
        description: previews
          ? `${previews.toLocaleString("en")} live UI component previews across ${types.length} types, grouped by what they do.`
          : "Live UI component previews from open-source libraries, grouped by type.",
        path: "/components",
      }),
      scripts: [
        jsonLdScript(
          breadcrumbJsonLd(site.SITE_URL, [{ name: "Components", path: "/components" }]),
        ),
        ...(types.length
          ? [
              jsonLdScript(
                itemListJsonLd(
                  site.SITE_URL,
                  "Component types",
                  types.map((t) => ({
                    name: t.label,
                    path: `/components/${encodePathSegment(t.type)}`,
                  })),
                ),
              ),
            ]
          : []),
      ],
    };
  },
  component: ComponentsHub,
});

function ComponentsHub() {
  const { types } = Route.useLoaderData();
  // `types` arrives most-searched first; groupTypes keeps group order, so re-sort within groups.
  const order = new Map(types.map((t, i) => [t.type, i]));
  const grouped = groupTypes(types).map((g) => ({
    ...g,
    items: [...g.items].sort((a, b) => (order.get(a.type) ?? 0) - (order.get(b.type) ?? 0)),
  }));
  const previewTotal = types.reduce((n, t) => n + t.previewCount, 0);
  const libraryTotal = Math.max(0, ...types.map((t) => t.libraryCount));
  const [active, setActive] = useState(grouped[0]?.group.id ?? "");

  useEffect(() => {
    const sections = [...document.querySelectorAll<HTMLElement>("[data-group]")];
    if (!sections.length || typeof IntersectionObserver !== "function") return;
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        const id = (hit?.target as HTMLElement | undefined)?.dataset.group;
        if (id) setActive(id);
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    for (const s of sections) io.observe(s);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    document
      .querySelector(`[data-group-link="${CSS.escape(active)}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);

  return (
    <>
      <div className="frame pt-12 lg:pt-10">
        <p className="meta-label lg:hidden">Browse</p>
        <h1 className="mt-3 text-4xl font-medium tracking-[-0.04em] sm:text-5xl lg:mt-0 lg:text-4xl">
          Components
        </h1>
        {types.length > 0 && (
          <p className="mt-3 flex flex-wrap gap-x-5 text-ui text-fg-muted">
            <span>
              <span className="text-fg tabular-nums">{previewTotal.toLocaleString("en")}</span> live
              previews
            </span>
            <span>
              <span className="text-fg tabular-nums">{types.length}</span> types
            </span>
            <span>
              up to <span className="text-fg tabular-nums">{libraryTotal}</span> libraries per type
            </span>
          </p>
        )}
      </div>

      {types.length === 0 ? (
        <section className="frame mt-12 space-y-10">
          <div className="hairline rounded-stage p-8">
            <h2 className="text-xl font-semibold tracking-[-0.025em]">No previews published yet</h2>
            <p className="mt-2 max-w-2xl text-fg-muted">
              Component types appear here once previews are built and loaded into the database.
              These are the types we classify:
            </p>
          </div>
          {TYPE_GROUPS.map((group) => (
            <div key={group.id}>
              <h2 className="meta-label mb-3">{group.label}</h2>
              <div className="flex flex-wrap gap-2.5">
                {group.types.map((type) => (
                  <span key={type} className={chip(false)}>
                    {typeLabel(type)}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </section>
      ) : (
        <>
          <nav
            className="sticky top-14 z-30 mt-8 bg-bg/85 py-3 backdrop-blur-xl lg:hidden"
            aria-label="Component groups"
          >
            <div className="frame flex gap-2 overflow-x-auto [scrollbar-width:none]">
              {grouped.map(({ group, items }) => {
                const on = group.id === active;
                return (
                  <a
                    key={group.id}
                    href={`#${group.id}`}
                    data-group-link={group.id}
                    className={chip(on)}
                    aria-current={on ? "true" : undefined}
                  >
                    {group.label}
                    <span className={chipCount(on)}>{items.length}</span>
                  </a>
                );
              })}
            </div>
          </nav>
          <div className="frame mt-10 space-y-24">
            {grouped.map(({ group, items }, gi) => (
              <section
                key={group.id}
                id={group.id}
                data-group={group.id}
                className="scroll-mt-[calc(var(--header-h)+5rem)]"
                aria-labelledby={`g-${group.id}`}
              >
                <h2
                  id={`g-${group.id}`}
                  className="mb-10 flex items-baseline gap-3 text-3xl font-semibold tracking-[-0.04em] lg:mb-6 lg:text-xl lg:tracking-[-0.02em]"
                >
                  {group.label}
                  <span className="font-mono text-meta font-normal tracking-normal text-fg-subtle tabular-nums">
                    {items.length}
                  </span>
                </h2>
                <div className="grid gap-x-5 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
                  {items.map((t, ti) => (
                    <div key={t.type} className="flex min-w-0 flex-col gap-3">
                      <TypeCard
                        type={t.type}
                        label={t.label}
                        count={t.libraryCount}
                        tiles={t.tiles}
                        to="components"
                        eager={gi === 0 && ti < 3}
                      />
                      <div className="flex items-center justify-between gap-3 px-1 text-meta text-fg-subtle">
                        <span className="tabular-nums">
                          {t.previewCount.toLocaleString("en")} previews
                        </span>
                        {t.hasCompare && (
                          <Link
                            to="/compare/$type"
                            params={{ type: t.type }}
                            className={button("ghost", "sm", "-mr-2")}
                          >
                            <Icon name="expand" size={14} />
                            Compare
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}
