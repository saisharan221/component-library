import { humanizeSlug } from "@cc/core";
import { button, chip, cn, Icon } from "@cc/ui";
import { createFileRoute, Link, notFound, type SearchSchemaInput } from "@tanstack/react-router";
import { type KeyboardEvent, useCallback, useEffect, useRef } from "react";
import { Breadcrumbs, crumbLink } from "../../components/CompareGrid.tsx";
import { CropStage } from "../../components/sites/Crop.tsx";
import { Claim, Inspector } from "../../components/sites/Inspector.tsx";
import { ScreenNotes } from "../../components/sites/ScreenNotes.tsx";
import { SiteLogo } from "../../components/sites/SiteLogo.tsx";
import { SpotlightViewer } from "../../components/sites/SpotlightViewer.tsx";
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

/** Every part of the site as a chip (name, then type): one row, arrow keys move between them. */
function PartChips({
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
    <div
      ref={ref}
      role="toolbar"
      aria-label="Parts"
      onKeyDown={onKeyDown}
      className="-mx-[var(--frame-x)] flex gap-2 overflow-x-auto px-[var(--frame-x)] pb-1 [mask-image:linear-gradient(to_right,transparent,#000_var(--frame-x),#000_calc(100%-var(--frame-x)),transparent)] [scrollbar-width:none]"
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
            className={chip(on)}
          >
            {p.label}
            <span className={cn("font-normal", on ? "opacity-60" : "text-fg-subtle")}>
              {p.typeLabel}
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
                  className="aspect-[4/3] shadow-tile transition-shadow duration-200 group-hover:shadow-lift group-focus-visible:shadow-[0_0_0_2px_var(--bg),0_0_0_4px_var(--fg)]"
                />
                <span className="px-1">
                  <span className="flex min-w-0 items-center gap-2">
                    <SiteLogo name={s.name} logo={s.logo} size={16} />
                    <span className="truncate text-ui font-medium text-fg">{s.name}</span>
                  </span>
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

  const parts = page?.parts ?? [];
  const hero = parts.find((p) => `${slug}/${p.key}` === page?.site.hero);
  // Something is always selected, so the answer is on screen before any click.
  const selected = parts.find((p) => p.key === search.part) ?? hero ?? parts[0] ?? null;
  const screen = page?.screens.find((s) => s.slug === selected?.screen) ?? page?.screens[0] ?? null;

  const select = useCallback(
    (key: string) => navigate({ search: { part: key }, replace: true, resetScroll: false }),
    [navigate],
  );

  if (!page || !screen) {
    return (
      <div className="frame pt-14 pb-16 lg:pt-10 [&_:focus-visible]:outline-fg">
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
    <div className="frame pt-10 pb-16 lg:pt-8 [&_:focus-visible]:outline-fg">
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
          <div className="flex items-center gap-3">
            <SiteLogo name={s.name} logo={s.logo} size={24} />
            <h1 className="text-5xl leading-none font-medium tracking-[-0.045em] sm:text-6xl lg:text-4xl lg:tracking-[-0.035em]">
              {s.name}
            </h1>
          </div>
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
              <PartChips parts={parts} selected={selected.key} onSelect={select} />
            </div>
          )}

          <div className="mt-5 grid items-start gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,1.45fr)_minmax(19rem,1fr)]">
            <div className="min-w-0 lg:sticky lg:top-6">
              <SpotlightViewer
                siteName={s.name}
                screen={screen}
                parts={screenParts}
                selected={selected}
                onSelect={select}
              />
              <p className="mt-3 text-meta text-fg-subtle">
                {s.name}, {screen.title.toLowerCase()}, captured {captureDate(screen.capturedAt)}{" "}
                from{" "}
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
            </div>
            <Inspector
              key={selected.key}
              siteSlug={s.slug}
              siteName={s.name}
              siteUrl={s.url}
              part={selected}
            />
          </div>
          <ScreenNotes screens={page.screens} current={screen.slug} className="mt-20" />
        </>
      )}

      <MoreSites sites={page.more} />
    </div>
  );
}
