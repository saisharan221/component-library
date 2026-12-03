import { humanizeSlug } from "@cc/core";
import { button, chip, cn, Icon } from "@cc/ui";
import { createFileRoute, Link, notFound, type SearchSchemaInput } from "@tanstack/react-router";
import { useCallback, useEffect } from "react";
import { Breadcrumbs, crumbLink } from "../../components/CompareGrid.tsx";
import { Claim, PartPanel } from "../../components/sites/PartPanel.tsx";
import { SiteCard } from "../../components/sites/SiteCard.tsx";
import { SiteViewer } from "../../components/sites/SiteViewer.tsx";
import { breadcrumbJsonLd, canonicalUrl, jsonLdScript, seo } from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";
import { fetchSitePage } from "../../lib/sites.functions.ts";
import type { PartView } from "../../lib/sites.server.ts";
import { captureDate, shortUrl, sitePath } from "../../lib/sites.ts";

interface SiteSearch {
  /** Screen slug; ignored when `part` names a screen. */
  screen?: string;
  /** `<screen>/<part>`: the selected part, shareable. */
  part?: string;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const KEY = /^[a-z0-9-]{1,60}(?:\/[a-z0-9-]{1,60})?$/;

export const Route = createFileRoute("/sites/$slug")({
  validateSearch: (search: Record<string, unknown> & SearchSchemaInput): SiteSearch => {
    const screen =
      typeof search.screen === "string" && KEY.test(search.screen) ? search.screen : undefined;
    const part = typeof search.part === "string" && KEY.test(search.part) ? search.part : undefined;
    return { ...(screen ? { screen } : {}), ...(part ? { part } : {}) };
  },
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
    const first = page?.screens[0];
    const description = page
      ? `${page.site.summary} ${page.parts.length} parts of ${name} outlined, each with the closest open-source components to build it.`
      : undefined;
    return {
      ...seo({
        siteUrl: site.SITE_URL,
        siteName: site.SITE_NAME,
        title: `${name} UI, taken apart`,
        description,
        path,
        ...(first
          ? {
              image: first.thumb,
              imageWidth: 960,
              imageHeight: Math.round((960 * first.height) / first.width),
            }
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
                name: `${name} UI, taken apart`,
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

function PartList({
  parts,
  onSelect,
}: {
  parts: readonly PartView[];
  onSelect: (key: string) => void;
}) {
  if (!parts.length) {
    return (
      <p className="text-meta text-fg-muted">
        No reviewed parts on this screen yet. Try another screen.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-meta font-medium text-fg-subtle">
        {parts.length} {parts.length === 1 ? "part" : "parts"} on this screen
      </h2>
      <ul className="flex flex-col gap-1">
        {parts.map((p) => (
          <li key={p.key}>
            <button
              type="button"
              onClick={() => onSelect(p.key)}
              className="flex h-12 w-full items-center gap-3 rounded-item px-3 text-left transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{p.label}</span>
              <span className="shrink-0 text-meta text-fg-subtle">{p.typeLabel}</span>
              <Icon name="chevronRight" size={14} className="shrink-0 text-fg-subtle" />
            </button>
          </li>
        ))}
      </ul>
      <p className="px-3 text-meta text-fg-subtle">
        Or pick an outline on the screenshot. Arrow keys move between parts.
      </p>
    </div>
  );
}

function SitePageView() {
  const { slug } = Route.useParams();
  const { page, dbConfigured } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const select = useCallback(
    (key: string | null, screen?: string) =>
      navigate({
        search: (prev) => ({
          ...prev,
          part: key ?? undefined,
          // Closing a part stays on its screen.
          screen: key ? undefined : (screen ?? prev.part?.split("/")[0] ?? prev.screen),
        }),
        replace: true,
        resetScroll: false,
      }),
    [navigate],
  );

  const parts = page?.parts ?? [];
  const selected = parts.find((p) => p.key === search.part) ?? null;
  // Open on the first screen that has reviewed parts, unless the link names one.
  const firstWithParts = page?.screens.find((sc) => parts.some((p) => p.screen === sc.slug));
  const screenSlug =
    selected?.screen ?? search.screen ?? firstWithParts?.slug ?? page?.screens[0]?.slug;
  const screen = page?.screens.find((s) => s.slug === screenSlug) ?? page?.screens[0];
  const screenParts = parts.filter((p) => p.screen === screen?.slug);

  // On phones the part opens in a bottom sheet: keep the part itself in view above it, just
  // under the sticky header, whether it came from a tap or a shared link.
  const selectedKey = selected?.key;
  useEffect(() => {
    if (!selectedKey || !window.matchMedia("(max-width: 1023px)").matches) return;
    const el = [...document.querySelectorAll<HTMLElement>(`[data-part="${selectedKey}"]`)].find(
      (b) => b.offsetParent !== null,
    );
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 88;
    window.scrollTo({ top: Math.max(0, top) });
  }, [selectedKey]);

  // Escape closes the part from anywhere on the page (the sheet on phones, the panel on desktop).
  useEffect(() => {
    if (!selected) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) select(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, select]);

  if (!page || !screen) {
    return (
      <div className="frame pt-14 pb-16 lg:pt-10">
        <h1 className="text-4xl font-medium tracking-[-0.035em]">{humanizeSlug(slug)}</h1>
        <div className="hairline mt-10 flex flex-col items-start gap-4 rounded-stage p-8">
          <p className="max-w-2xl text-fg-muted">
            {dbConfigured
              ? "This teardown isn't published."
              : "This deployment has no database configured, so there are no sites to show."}
          </p>
          <Link to="/sites" className={button("secondary", "md")}>
            All sites
          </Link>
        </div>
      </div>
    );
  }

  const { site: s } = page;
  return (
    <div className="frame pt-10 pb-16 lg:pt-8">
      <Breadcrumbs
        className="mb-5"
        trail={[
          <Link key="sites" to="/sites" className={crumbLink}>
            Sites
          </Link>,
        ]}
        current={s.name}
      />
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 max-w-3xl">
          <h1 className="text-5xl leading-none font-medium tracking-[-0.045em] sm:text-6xl lg:text-4xl lg:tracking-[-0.035em]">
            {s.name}
          </h1>
          <p className="mt-3 text-lg text-fg-muted lg:text-ui">{s.summary}</p>
        </div>
        <a
          href={s.url}
          target="_blank"
          rel="noreferrer noopener"
          className={button("secondary", "sm")}
          title={`Open ${s.name} in a new tab`}
        >
          Visit {shortUrl(s.url)}
          <Icon name="arrowUpRight" size={13} />
        </a>
      </header>

      <dl className="mt-6 grid gap-x-10 gap-y-4 text-meta sm:grid-cols-[auto_1fr]">
        <div className="flex flex-col gap-1">
          <dt className="text-fg-subtle">Category</dt>
          <dd className="text-fg">
            <Link
              to="/sites"
              search={{ category: s.category as never }}
              className="hover:underline"
            >
              {s.categoryLabel}
            </Link>
            {s.ossAlternativeTo && (
              <span className="block text-fg-muted">
                Open-source alternative to {s.ossAlternativeTo}
              </span>
            )}
          </dd>
        </div>
        {s.builtWith.length > 0 && (
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="text-fg-subtle">Built with</dt>
            <dd className="flex flex-wrap gap-x-6 gap-y-3">
              {s.builtWith.map((c) => (
                <div key={c.name} className="min-w-0 max-w-sm">
                  <Claim claim={{ ...c, note: c.tag === "likely" ? c.note : null }} />
                </div>
              ))}
            </dd>
          </div>
        )}
      </dl>

      {page.screens.length > 1 && (
        <nav
          aria-label={`${s.name} screens`}
          className="-mx-[var(--frame-x)] mt-8 flex gap-2 overflow-x-auto px-[var(--frame-x)] [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
        >
          {page.screens.map((sc) => {
            const on = sc.slug === screen.slug;
            const count = parts.filter((p) => p.screen === sc.slug).length;
            return (
              <Link
                key={sc.slug}
                to="/sites/$slug"
                params={{ slug }}
                search={{ screen: sc.slug }}
                replace
                resetScroll={false}
                aria-current={on ? "page" : undefined}
                className={chip(on)}
              >
                {sc.title}
                {count > 0 && (
                  <span
                    className={cn(
                      "font-mono text-2xs tabular-nums",
                      on ? "opacity-60" : "text-fg-subtle",
                    )}
                  >
                    {count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      )}

      <div className="mt-6 grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="min-w-0">
          <SiteViewer
            siteName={s.name}
            screen={screen}
            parts={screenParts}
            selected={selected?.key ?? null}
            onSelect={(key) => select(key)}
            variant="desktop"
            className={cn(screen.imagePhone && "max-sm:hidden")}
          />
          {screen.imagePhone && (
            <SiteViewer
              siteName={s.name}
              screen={screen}
              parts={screenParts}
              selected={selected?.key ?? null}
              onSelect={(key) => select(key)}
              variant="phone"
              className="sm:hidden"
            />
          )}
          <p className="mt-3 text-meta text-fg-subtle">
            Screenshot of {s.name}, {screen.title.toLowerCase()}, taken{" "}
            {captureDate(screen.capturedAt)} from{" "}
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

        <aside
          id="site-part-panel"
          aria-labelledby={selected ? "site-part-title" : undefined}
          aria-label={selected ? undefined : "Parts"}
          className={cn(
            "min-w-0 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:[scrollbar-width:thin]",
            selected &&
              "max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-50 max-lg:max-h-[64dvh] max-lg:overflow-y-auto max-lg:overscroll-contain max-lg:rounded-t-stage max-lg:bg-bg-raised max-lg:px-5 max-lg:pt-5 max-lg:pb-[max(1.25rem,env(safe-area-inset-bottom))] max-lg:shadow-pop",
          )}
        >
          {selected ? (
            <PartPanel
              key={selected.key}
              siteSlug={s.slug}
              siteName={s.name}
              siteUrl={s.url}
              part={selected}
              onClose={() => select(null)}
            />
          ) : (
            <PartList parts={screenParts} onSelect={(key) => select(key)} />
          )}
        </aside>
      </div>

      {page.more.length > 0 && (
        <section aria-labelledby="more-sites" className="mt-24">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="more-sites" className="text-xl font-semibold tracking-[-0.025em]">
              More teardowns
            </h2>
            <Link to="/sites" className="text-meta font-medium text-fg-muted hover:text-fg">
              All sites
            </Link>
          </div>
          <ul className="mt-6 grid gap-x-6 gap-y-12 sm:grid-cols-2 xl:grid-cols-3">
            {page.more.slice(0, 3).map((o) => (
              <li key={o.slug} className="min-w-0">
                <SiteCard site={o} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
