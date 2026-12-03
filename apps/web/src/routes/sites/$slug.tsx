import { humanizeSlug } from "@cc/core";
import { button, chip, cn, Icon } from "@cc/ui";
import { createFileRoute, Link, notFound, type SearchSchemaInput } from "@tanstack/react-router";
import { type KeyboardEvent, useCallback, useEffect, useRef } from "react";
import { Breadcrumbs, crumbLink } from "../../components/CompareGrid.tsx";
import { CropStage } from "../../components/sites/Crop.tsx";
import { Claim, Inspector } from "../../components/sites/Inspector.tsx";
import { SiteViewer } from "../../components/sites/SiteViewer.tsx";
import { breadcrumbJsonLd, canonicalUrl, jsonLdScript, seo } from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";
import { fetchSitePage } from "../../lib/sites.functions.ts";
import type { PartView, SiteSummary } from "../../lib/sites.server.ts";
import { captureDate, shortUrl, sitePath } from "../../lib/sites.ts";

interface SiteSearch {
  /** `<screen>/<part>`: the selected part, shareable. */
  part?: string;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const KEY = /^[a-z0-9-]{1,60}\/[a-z0-9-]{1,60}$/;

export const Route = createFileRoute("/sites/$slug")({
  validateSearch: (search: Record<string, unknown> & SearchSchemaInput): SiteSearch =>
    typeof search.part === "string" && KEY.test(search.part) ? { part: search.part } : {},
  loader: async ({ params }) => {
    if (!SLUG.test(params.slug)) throw notFound();
    const result = await fetchSitePage({ data: { slug: params.slug } });
    if (result.dbConfigured && !result.page) throw notFound();
    return result;
  },
  head: ({ params, loaderData }) => {
    const page = loaderData?.page;
    const name = page?.site.name ?? humanizeSlug(params.slug);
    const path = sitePath(params.slug);
    const lead =
      page?.parts.find((p) => `${params.slug}/${p.key}` === page.site.hero) ?? page?.parts[0];
    const description = page
      ? `${page.site.summary} ${page.parts.length} parts of ${name}, each next to the closest open-source component to build it.`
      : undefined;
    const image = lead?.crop ?? null;
    return {
      ...seo({
        siteUrl: site.SITE_URL,
        siteName: site.SITE_NAME,
        title: `${name} UI, part by part`,
        description,
        path,
        ...(image
          ? { image: image.light, imageWidth: image.width, imageHeight: image.height }
          : {}),
      }),
      scripts: [
        jsonLdScript(
          breadcrumbJsonLd(site.SITE_URL, [
            { name: "Sites", path: "/sites" },
            { name, path },
          ]),
        ),
        ...(page
          ? [
              jsonLdScript({
                "@context": "https://schema.org",
                "@type": "CollectionPage",
                name: `${name} UI, part by part`,
                url: canonicalUrl(site.SITE_URL, path),
                ...(description ? { description } : {}),
                about: { "@type": "SoftwareApplication", name, url: page.site.url },
                image: page.screens.map((s) => s.imageLight),
              }),
            ]
          : []),
      ],
    };
  },
  component: SitePageView,
});

/** Every part of the site as its own crop: pick one and the inspector answers at once. */
function PartRail({
  parts,
  selected,
  onSelect,
}: {
  parts: readonly PartView[];
  selected: string;
  onSelect: (key: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const rail = ref.current;
    const on = rail?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!rail || !on) return;
    const left = on.offsetLeft - rail.offsetLeft;
    if (left < rail.scrollLeft || left + on.offsetWidth > rail.scrollLeft + rail.clientWidth) {
      rail.scrollLeft = left - rail.clientWidth / 2 + on.offsetWidth / 2;
    }
  }, [selected]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (!step) return;
    event.preventDefault();
    const at = parts.findIndex((p) => p.key === selected);
    const next = parts[(at + step + parts.length) % parts.length];
    if (!next) return;
    onSelect(next.key);
    ref.current?.querySelector<HTMLElement>(`[data-part="${next.key}"]`)?.focus();
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: arrow keys move between the buttons inside.
    <div
      ref={ref}
      role="toolbar"
      aria-label="Parts"
      onKeyDown={onKeyDown}
      className="-mx-[var(--frame-x)] flex gap-3 overflow-x-auto px-[var(--frame-x)] pt-1 pb-2 [scrollbar-width:none]"
    >
      {parts.map((p) => {
        const on = p.key === selected;
        return (
          <button
            key={p.key}
            type="button"
            data-part={p.key}
            aria-pressed={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onSelect(p.key)}
            title={`${p.label} (${p.typeLabel})`}
            className="group flex w-32 shrink-0 flex-col gap-1.5 rounded-card text-left outline-none"
          >
            {p.crop ? (
              <CropStage
                crop={p.crop}
                alt=""
                pad="p-2"
                className={cn(
                  "aspect-[4/3] w-full transition-shadow duration-150",
                  on
                    ? "shadow-[0_0_0_2px_var(--bg),0_0_0_4px_var(--accent)]"
                    : "shadow-tile group-hover:shadow-lift dark:shadow-[0_0_0_1px_var(--line)]",
                  "group-focus-visible:shadow-[0_0_0_2px_var(--bg),0_0_0_4px_var(--accent)]",
                )}
              />
            ) : (
              <span className="aspect-[4/3] w-full rounded-card bg-surface" />
            )}
            <span
              className={cn(
                "truncate px-1 text-meta transition-colors",
                on ? "font-medium text-fg" : "text-fg-muted group-hover:text-fg",
              )}
            >
              {p.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Other sites as a light row: each one's hero part and name. */
function MoreSites({ sites }: { sites: readonly SiteSummary[] }) {
  if (!sites.length) return null;
  return (
    <section aria-labelledby="more-sites" className="mt-24">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="more-sites" className="text-xl font-semibold tracking-[-0.025em]">
          More sites
        </h2>
        <Link to="/sites" search={{}} className="text-meta font-medium text-fg-muted hover:text-fg">
          All sites
        </Link>
      </div>
      <ul className="-mx-[var(--frame-x)] mt-5 flex gap-4 overflow-x-auto px-[var(--frame-x)] pb-2 [scrollbar-width:none]">
        {sites.map((s) =>
          s.hero ? (
            <li key={s.slug} className="w-44 shrink-0 sm:w-48">
              <Link
                to="/sites/$slug"
                params={{ slug: s.slug }}
                search={{ part: s.hero.key }}
                className="group flex flex-col gap-2 rounded-card outline-none"
              >
                <CropStage
                  crop={s.hero.crop}
                  alt={`${s.name}: ${s.hero.label}`}
                  pad="p-3"
                  className="aspect-[4/3] shadow-tile transition-shadow duration-200 group-hover:shadow-lift group-focus-visible:shadow-[0_0_0_2px_var(--bg),0_0_0_4px_var(--accent)]"
                />
                <span className="px-1">
                  <span className="block truncate text-ui font-medium text-fg">{s.name}</span>
                  <span className="block truncate text-meta text-fg-subtle">{s.hero.label}</span>
                </span>
              </Link>
            </li>
          ) : null,
        )}
      </ul>
    </section>
  );
}

function SitePageView() {
  const { slug } = Route.useParams();
  const { page, dbConfigured } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const inspectorRef = useRef<HTMLDivElement>(null);

  const parts = page?.parts ?? [];
  const hero = parts.find((p) => `${slug}/${p.key}` === page?.site.hero);
  // Something is always selected, so the answer is on screen before any click.
  const selected = parts.find((p) => p.key === search.part) ?? hero ?? parts[0] ?? null;
  const screen = page?.screens.find((s) => s.slug === selected?.screen) ?? page?.screens[0] ?? null;

  const select = useCallback(
    (key: string, reveal = false) => {
      navigate({ search: { part: key }, replace: true, resetScroll: false });
      // Picked on the screenshot below: bring the answer into view (the user asked for it).
      if (reveal) inspectorRef.current?.scrollIntoView({ block: "start" });
    },
    [navigate],
  );

  if (!page || !screen) {
    return (
      <div className="frame pt-14 pb-16 lg:pt-10">
        <h1 className="text-4xl font-medium tracking-[-0.035em]">{humanizeSlug(slug)}</h1>
        <div className="hairline mt-10 flex flex-col items-start gap-4 rounded-stage p-8">
          <p className="max-w-2xl text-fg-muted">
            {dbConfigured
              ? "This site isn't published."
              : "This deployment has no database configured, so there are no sites to show."}
          </p>
          <Link to="/sites" search={{}} className={button("secondary", "md")}>
            All sites
          </Link>
        </div>
      </div>
    );
  }

  const { site: s } = page;
  const screenParts = parts.filter((p) => p.screen === screen.slug);
  return (
    <div className="frame pt-10 pb-16 lg:pt-8">
      <Breadcrumbs
        className="mb-5"
        trail={[
          <Link key="sites" to="/sites" search={{}} className={crumbLink}>
            Sites
          </Link>,
        ]}
        current={s.name}
      />
      <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 max-w-3xl">
          <h1 className="text-5xl leading-none font-medium tracking-[-0.045em] sm:text-6xl lg:text-4xl lg:tracking-[-0.035em]">
            {s.name}
          </h1>
          <p className="mt-3 text-lg text-fg-muted lg:text-ui">{s.summary}</p>
          {s.builtWith.length > 0 && (
            <p className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-2">
              <span className="text-meta text-fg-subtle">Built with</span>
              {s.builtWith.map((c) => (
                <Claim key={c.name} claim={c} size="meta" />
              ))}
            </p>
          )}
        </div>
        <a
          href={s.url}
          target="_blank"
          rel="noreferrer noopener"
          className={button("secondary", "sm")}
          title={`Open ${s.name} in a new tab`}
        >
          {shortUrl(s.url)}
          <Icon name="arrowUpRight" size={13} />
        </a>
      </header>

      {parts.length === 0 || !selected ? (
        <p className="mt-10 text-fg-muted">No reviewed parts yet.</p>
      ) : (
        <>
          {parts.length > 1 && (
            <div className="mt-8">
              <PartRail parts={parts} selected={selected.key} onSelect={(key) => select(key)} />
            </div>
          )}

          <div ref={inspectorRef} className="mt-6 scroll-mt-20 lg:scroll-mt-6">
            <Inspector
              key={selected.key}
              siteSlug={s.slug}
              siteName={s.name}
              siteUrl={s.url}
              part={selected}
            />
          </div>

          <section aria-labelledby="where" className="mt-20">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3">
              <h2 id="where" className="text-xl font-semibold tracking-[-0.025em]">
                Where it lives
              </h2>
              {page.screens.length > 1 && (
                <nav aria-label={`${s.name} screens`} className="flex flex-wrap gap-2">
                  {page.screens.map((sc) => {
                    const first = parts.find((p) => p.screen === sc.slug);
                    const on = sc.slug === screen.slug;
                    return first ? (
                      <button
                        key={sc.slug}
                        type="button"
                        aria-pressed={on}
                        onClick={() => select(first.key)}
                        className={chip(on)}
                      >
                        {sc.title}
                      </button>
                    ) : null;
                  })}
                </nav>
              )}
            </div>
            <SiteViewer
              siteName={s.name}
              screen={screen}
              parts={screenParts}
              selected={selected.key}
              onSelect={(key) => key && select(key, true)}
              variant="desktop"
              className={cn("mt-5", screen.imagePhone && "max-sm:hidden")}
            />
            {screen.imagePhone && (
              <SiteViewer
                siteName={s.name}
                screen={screen}
                parts={screenParts}
                selected={selected.key}
                onSelect={(key) => key && select(key, true)}
                variant="phone"
                className="mt-5 sm:hidden"
              />
            )}
            <p className="mt-3 text-meta text-fg-subtle">
              {s.name}, {screen.title.toLowerCase()}, captured {captureDate(screen.capturedAt)} from{" "}
              <a
                href={screen.sourceUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="text-fg-muted underline decoration-line-strong underline-offset-4 hover:text-fg"
              >
                {shortUrl(screen.sourceUrl)}
              </a>
              .
            </p>
          </section>
        </>
      )}

      <MoreSites sites={page.more} />
    </div>
  );
}
