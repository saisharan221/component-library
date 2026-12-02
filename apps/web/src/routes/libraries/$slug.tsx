import { compactNumber, domainOf, humanizeSlug, typeLabel } from "@cc/core";
import { Badge, button, card, chip, Icon } from "@cc/ui";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import {
  Breadcrumbs,
  crumbLink,
  LibMark,
  ShowMore,
  useProgressive,
} from "../../components/CompareGrid.tsx";
import { PreviewCard } from "../../components/PreviewCard.tsx";
import { fetchLibraryDetail } from "../../lib/catalog.functions.ts";
import type { LibraryDetail } from "../../lib/catalog.server.ts";
import {
  breadcrumbJsonLd,
  canonicalUrl,
  encodePathSegment,
  jsonLdScript,
  seo,
} from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";

export const Route = createFileRoute("/libraries/$slug")({
  loader: async ({ params }) => {
    const result = await fetchLibraryDetail({ data: { slug: params.slug } });
    // Only a configured catalog can say a library doesn't exist.
    if (result.dbConfigured && !result.detail) throw notFound();
    return result;
  },
  head: ({ params, loaderData }) => {
    const lib = loaderData?.detail?.library;
    const name = lib?.name ?? humanizeSlug(params.slug);
    const path = `/libraries/${encodePathSegment(params.slug)}`;
    const previewCount = loaderData?.detail?.previews.length ?? 0;
    const description = lib
      ? `${name}: ${lib.description ? lib.description.slice(0, 120) : "UI component library"}. ${previewCount ? `${previewCount} live previews, ` : ""}${lib.licence}.`
      : undefined;
    const scripts = [
      jsonLdScript(
        breadcrumbJsonLd(site.SITE_URL, [
          { name: "Libraries", path: "/libraries" },
          { name, path },
        ]),
      ),
    ];
    if (lib) {
      scripts.push(
        jsonLdScript({
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: `${name} components`,
          url: canonicalUrl(site.SITE_URL, path),
          ...(description ? { description } : {}),
          about: {
            "@type": "SoftwareSourceCode",
            name,
            ...(lib.homepage ? { url: lib.homepage } : {}),
            ...(lib.repo ? { codeRepository: repoUrl(lib.repo) } : {}),
            license: lib.licence,
          },
        }),
      );
    }
    const head = seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: name,
      description,
      path,
    });
    // Thin pages (no previews) stay out of the index.
    if (lib && previewCount < 3) head.meta.push({ name: "robots", content: "noindex" });
    return { ...head, scripts };
  },
  component: LibraryDetailPage,
});

function repoUrl(repo: string): string {
  return /^https?:\/\//.test(repo) ? repo : `https://github.com/${repo}`;
}

function LibraryDetailPage() {
  const { slug } = Route.useParams();
  const { detail } = Route.useLoaderData();

  if (!detail) {
    return (
      <div className="frame pt-14">
        <Breadcrumb name={humanizeSlug(slug)} />
        <h1 className="text-4xl font-medium tracking-[-0.04em] sm:text-5xl">
          {humanizeSlug(slug)}
        </h1>
        <div className="hairline mt-10 rounded-stage p-8">
          <p className="max-w-2xl text-fg-muted">
            Library details aren&apos;t available on this deployment (no database configured).
          </p>
          <Link to="/libraries" className={button("secondary", "md", "mt-5")}>
            All libraries
          </Link>
        </div>
      </div>
    );
  }

  return <LibraryDetailView detail={detail} />;
}

function LibraryDetailView({ detail }: { detail: LibraryDetail }) {
  const { library: l, previews, items, compareTypes } = detail;
  // Large libraries render in steps so the first paint stays light.
  const previewPages = useProgressive(l.slug);
  const itemPages = useProgressive(l.slug);
  const shownPreviews = previews.slice(0, previewPages.limit);
  const shownItems = items.slice(0, itemPages.limit);
  const meta: [string, string | null][] = [
    ["Source", l.adapterLabel],
    ["Framework", l.framework ? l.framework.charAt(0).toUpperCase() + l.framework.slice(1) : null],
    ["Licence", l.licence],
    ["Pricing", l.pricing],
    ["Author", l.author],
    ["GitHub stars", l.stars ? compactNumber(l.stars) : null],
    ["Registry items", l.itemCount ? l.itemCount.toLocaleString("en") : null],
  ];

  return (
    <div className="frame pt-12">
      <Breadcrumb name={l.name} />
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:gap-7">
        <LibMark name={l.name} logo={l.logo} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-4xl font-medium tracking-[-0.04em] sm:text-5xl">{l.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge
              className={
                l.licenceClass === "osi"
                  ? "bg-accent-soft text-accent-ink"
                  : l.licenceClass === "not-stated"
                    ? "text-warn"
                    : undefined
              }
            >
              {l.licence}
            </Badge>
            <Badge>{l.adapterLabel}</Badge>
            {l.featured && <Badge>Featured</Badge>}
            {l.archived && <Badge className="text-warn">Archived</Badge>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {l.homepage && (
            <a
              href={l.homepage}
              target="_blank"
              rel="noopener noreferrer"
              className={button("secondary", "md")}
            >
              {domainOf(l.homepage)}
              <Icon name="arrowUpRight" size={14} />
            </a>
          )}
          {l.repo && (
            <a
              href={repoUrl(l.repo)}
              target="_blank"
              rel="noopener noreferrer"
              className={button("ghost", "md")}
            >
              <Icon name="github" size={15} />
              Repository
            </a>
          )}
        </div>
      </div>
      {l.description && <p className="mt-6 max-w-3xl text-lg text-fg-muted">{l.description}</p>}

      <section className="mt-12 grid gap-8 md:grid-cols-[minmax(0,1fr)_22rem]">
        <div>
          {compareTypes.length > 0 && (
            <>
              <h2 className="meta-label mb-3">Compare its components</h2>
              <div className="flex flex-wrap gap-2.5">
                {compareTypes.map((t) => (
                  <Link
                    key={t.type}
                    to="/compare/$type"
                    params={{ type: t.type }}
                    className={chip(false)}
                  >
                    {t.label}
                    <Icon name="arrowRight" size={13} className="text-fg-subtle" />
                  </Link>
                ))}
              </div>
            </>
          )}
          <p className="mt-6 text-sm text-fg-subtle">
            Maintain {l.name}?{" "}
            <Link
              to="/submit"
              search={{ kind: "claim", library: l.slug }}
              className="text-fg underline decoration-line-strong underline-offset-4"
            >
              Claim this page
            </Link>{" "}
            or{" "}
            <Link
              to="/submit"
              search={{ kind: "opt_out", library: l.slug }}
              className="text-fg underline decoration-line-strong underline-offset-4"
            >
              opt out
            </Link>
            .
          </p>
        </div>
        <dl
          className={card(false, "grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-3 p-6 text-sm")}
        >
          {meta
            .filter((m): m is [string, string] => Boolean(m[1]))
            .map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-fg-subtle">{k}</dt>
                <dd className="break-words text-fg">{v}</dd>
              </div>
            ))}
        </dl>
      </section>

      {previews.length > 0 && (
        <section className="mt-20" aria-labelledby="previews">
          <h2 id="previews" className="mb-6 text-2xl font-semibold tracking-[-0.03em]">
            Live previews <span className="text-fg-subtle tabular-nums">{previews.length}</span>
          </h2>
          <div className="grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {shownPreviews.map((p, i) => (
              <div
                key={p.id}
                className="min-w-0 [contain-intrinsic-size:auto_320px] [content-visibility:auto]"
              >
                <PreviewCard entry={p} showLibrary={false} eager={i < 3} />
              </div>
            ))}
          </div>
          <ShowMore
            shown={shownPreviews.length}
            total={previews.length}
            noun="previews"
            onMore={previewPages.more}
            onAll={previewPages.all}
          />
        </section>
      )}

      {items.length > 0 && (
        <section className="mt-20" aria-labelledby="items">
          <h2 id="items" className="mb-6 text-2xl font-semibold tracking-[-0.03em]">
            Registry items{" "}
            <span className="text-fg-subtle tabular-nums">
              {l.itemCount > items.length ? `${items.length} of ${l.itemCount}` : items.length}
            </span>
          </h2>
          <div className="overflow-x-auto rounded-card bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="text-meta text-fg-subtle">
                <tr>
                  <th className="px-5 py-3 font-medium">Item</th>
                  <th className="px-5 py-3 font-medium">Type</th>
                  <th className="px-5 py-3 font-medium max-md:hidden">Install</th>
                  <th className="px-5 py-3 text-right font-medium">Files</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shownItems.map((item) => (
                  <tr key={item.id}>
                    <td className="px-5 py-3">
                      <span className="block font-medium text-fg">{item.title}</span>
                      <span className="block font-mono text-2xs text-fg-subtle">{item.name}</span>
                    </td>
                    <td className="px-5 py-3 text-fg-muted">
                      {item.componentType && item.componentType !== "other"
                        ? typeLabel(item.componentType)
                        : "—"}
                    </td>
                    <td className="max-w-[22rem] truncate px-5 py-3 font-mono text-xs text-fg-muted max-md:hidden">
                      {item.installCmd ?? "—"}
                    </td>
                    <td className="px-5 py-3 text-right text-fg-muted tabular-nums">
                      {item.fileCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ShowMore
            shown={shownItems.length}
            total={items.length}
            noun="items"
            onMore={itemPages.more}
            onAll={itemPages.all}
          />
        </section>
      )}
    </div>
  );
}

function Breadcrumb({ name }: { name: string }) {
  return (
    <Breadcrumbs
      className="mb-8"
      trail={[
        <Link key="libraries" to="/libraries" className={crumbLink}>
          Libraries
        </Link>,
      ]}
      current={name}
    />
  );
}
