import { factsLine, humanizeSlug } from "@cc/core";
import { button, card, Icon } from "@cc/ui";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Breadcrumbs, crumbLink, LibMark } from "../../components/CompareGrid.tsx";
import { ComponentActions } from "../../components/ComponentActions.tsx";
import { ComponentView } from "../../components/ComponentView.tsx";
import { PreviewCard } from "../../components/PreviewCard.tsx";
import { fetchComponentDetail } from "../../lib/catalog.functions.ts";
import {
  breadcrumbJsonLd,
  encodePathSegment,
  encodeSplatPath,
  jsonLdScript,
  seo,
  softwareSourceCodeJsonLd,
} from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";

/** `/c/<lib>/<item>` — item names may be nested (e.g. `/c/lib/forms/date-picker`). */
export const Route = createFileRoute("/c/$lib/$")({
  loader: async ({ params }) => {
    const item = params._splat ?? "";
    if (!item) throw notFound();
    const result = await fetchComponentDetail({ data: { lib: params.lib, item } });
    if (result.dbConfigured && !result.detail) throw notFound();
    return result;
  },
  head: ({ params, loaderData }) => {
    const item = params._splat ?? "";
    const detail = loaderData?.detail;
    const name = detail?.entry.title ?? humanizeSlug(item.split("/").pop() ?? item);
    const libraryName = detail?.entry.library ?? humanizeSlug(params.lib);
    const encodedItem = encodeSplatPath(item);
    const libPath = `/libraries/${encodePathSegment(params.lib)}`;
    const path = encodedItem
      ? `/c/${encodePathSegment(params.lib)}/${encodedItem}`
      : `/c/${encodePathSegment(params.lib)}`;
    const title = `${name} by ${libraryName}`;
    const e = detail?.entry;
    const description = e
      ? `${e.title}, a ${detail.typeLabel.toLowerCase()} from ${e.library}${e.author ? ` by ${e.author}` : ""}. Live preview, install command and source. ${e.licence}.`
      : undefined;
    return {
      ...seo({ siteUrl: site.SITE_URL, siteName: site.SITE_NAME, title, description, path }),
      scripts: [
        jsonLdScript(
          breadcrumbJsonLd(
            site.SITE_URL,
            // Mirrors the visible trail: comparable types sit under Compare, the rest under Libraries.
            detail && detail.compareCount > 0 && detail.componentType !== "other"
              ? [
                  { name: "Compare", path: "/compare" },
                  {
                    name: detail.typeLabel,
                    path: `/compare/${encodePathSegment(detail.componentType)}`,
                  },
                  { name: `${libraryName} ${name}`, path },
                ]
              : [
                  { name: "Libraries", path: "/libraries" },
                  { name: libraryName, path: libPath },
                  { name, path },
                ],
          ),
        ),
        jsonLdScript(
          softwareSourceCodeJsonLd(site.SITE_URL, {
            name: title,
            path,
            description,
            codeRepository: e?.homepage ?? undefined,
            license: e?.licence,
            programmingLanguage: e?.adapter === "html" ? "HTML" : "TypeScript",
            author: e?.author ?? undefined,
          }),
        ),
      ],
    };
  },
  component: ComponentDetailPage,
});

function ComponentDetailPage() {
  const { lib, _splat } = Route.useParams();
  const { detail } = Route.useLoaderData();
  const item = _splat ?? "";

  if (!detail) {
    return (
      <div className="frame pt-12">
        <Breadcrumbs
          className="mb-8"
          trail={[
            <Link key="libraries" to="/libraries" className={crumbLink}>
              Libraries
            </Link>,
            <Link key="library" to="/libraries/$slug" params={{ slug: lib }} className={crumbLink}>
              {humanizeSlug(lib)}
            </Link>,
          ]}
          current={humanizeSlug(item.split("/").pop() ?? item)}
        />
        <h1 className="text-4xl font-medium tracking-[-0.04em]">
          {humanizeSlug(item.split("/").pop() ?? item)}
        </h1>
        <div className="hairline mt-10 rounded-stage p-8">
          <p className="max-w-2xl text-fg-muted">
            The preview, install command and credits for{" "}
            <code className="font-mono text-sm">{`${lib}/${item}`}</code> aren&apos;t available on
            this deployment (no database configured).
          </p>
        </div>
      </div>
    );
  }

  const {
    entry: e,
    library,
    sameType,
    others,
    componentType,
    typeLabel: label,
    compareCount,
  } = detail;
  const packages = e.facts.packages.length
    ? e.facts.packages
        .map((x) => `${x}${e.facts.versions[x] ? `@${e.facts.versions[x]}` : ""}`)
        .join(", ")
    : "None";
  const meta: [string, string | null][] = [
    ["Library", e.library],
    ["Author", e.author],
    ["Type", label],
    ["Registry item", e.item],
    ["Licence", e.licence],
    ["Source", e.adapterLabel],
    ["Packages", packages],
    ["Built on", e.facts.primitives.join(", ") || null],
    ["Engine", e.facts.engines.join(", ") || null],
    ["Files", e.facts.filesAdded ? String(e.facts.filesAdded) : null],
    ["Preview size", e.sizeKB ? `${e.sizeKB} KB gzipped` : null],
  ];
  const comparable = compareCount > 0 && componentType !== "other";

  return (
    <div className="frame pt-12">
      {comparable ? (
        <Breadcrumbs
          className="mb-8"
          trail={[
            <Link key="compare" to="/compare" className={crumbLink}>
              Compare
            </Link>,
            <Link
              key="type"
              to="/compare/$type"
              params={{ type: componentType }}
              className={crumbLink}
            >
              {label}
            </Link>,
          ]}
          current={`${e.library} ${e.title}`}
        />
      ) : (
        <Breadcrumbs
          className="mb-8"
          trail={[
            <Link key="libraries" to="/libraries" className={crumbLink}>
              Libraries
            </Link>,
            <Link
              key="library"
              to="/libraries/$slug"
              params={{ slug: e.lib }}
              className={crumbLink}
            >
              {e.library}
            </Link>,
          ]}
          current={e.title}
        />
      )}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[18rem_minmax(0,1fr)] xl:grid-cols-[19rem_minmax(0,1fr)] xl:gap-12">
        <div className="flex min-w-0 flex-col gap-7 lg:pt-1">
          <div>
            <p className="meta-label mb-3">
              Component ·{" "}
              {componentType !== "other" ? (
                <Link
                  to="/components/$type"
                  params={{ type: componentType }}
                  className="underline decoration-line-strong underline-offset-4 transition-colors hover:text-fg hover:decoration-accent"
                  data-tip={`All ${label.toLowerCase()} components`}
                >
                  {label}
                </Link>
              ) : (
                label
              )}
            </p>
            <Link
              to="/libraries/$slug"
              params={{ slug: e.lib }}
              className="inline-flex items-center gap-2.5 text-sm font-medium text-fg-muted transition-colors hover:text-fg"
            >
              <LibMark name={e.library} logo={e.logo} size="sm" />
              {e.library}
            </Link>
            <h1 className="mt-3 text-4xl leading-[1.05] font-medium tracking-[-0.04em]">
              {e.title}
            </h1>
            <p className="mt-3 flex flex-wrap gap-x-4 text-sm text-fg-subtle">
              <span>{label}</span>
              <span>{e.adapterLabel}</span>
              <span>{e.licence}</span>
            </p>
          </div>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-meta text-fg-muted">
            {factsLine(e).map((part) => (
              <span key={part}>{part}</span>
            ))}
          </p>
          <ComponentActions entry={e} />
          {comparable && (
            <Link
              to="/compare/$type"
              params={{ type: componentType }}
              search={{ pick: e.id }}
              data-tip={`Side by side with other ${label.toLowerCase()}s`}
              className={button("secondary", "md", "w-full")}
            >
              <Icon name="expand" size={15} />
              Compare with {compareCount} others
            </Link>
          )}
        </div>
        <ComponentView entry={e} />
      </div>

      <section
        className="mt-24 grid grid-cols-1 gap-10 md:grid-cols-[minmax(0,1fr)_24rem]"
        aria-labelledby="about"
      >
        <div>
          <h2 id="about" className="mb-4 text-2xl font-semibold tracking-[-0.03em]">
            About
          </h2>
          <p className="max-w-2xl text-ui leading-relaxed text-fg-muted">
            {detail.description ?? `${e.title} is a ${label.toLowerCase()} from ${e.library}.`}{" "}
            Rendered from {e.library}&apos;s own source in its default styling. Copied code keeps a
            header with the library, author, licence and source.
          </p>
          {library?.homepage && (
            <a
              href={library.homepage}
              target="_blank"
              rel="noopener noreferrer"
              className={button("ghost", "md", "mt-5 -ml-4")}
            >
              {e.library} docs
              <Icon name="arrowUpRight" size={14} />
            </a>
          )}
        </div>
        <dl
          className={card(
            false,
            "grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-4 gap-y-3 p-6 text-sm",
          )}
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

      {sameType.length > 0 && (
        <section className="mt-24" aria-labelledby="same-type">
          <div className="mb-6 flex items-center justify-between gap-4">
            <h2 id="same-type" className="text-2xl font-semibold tracking-[-0.03em]">
              Same type from other libraries
            </h2>
            {comparable && (
              <Link
                to="/compare/$type"
                params={{ type: componentType }}
                search={{ pick: e.id }}
                className={button("ghost", "sm")}
              >
                Compare all
                <Icon name="arrowRight" size={14} />
              </Link>
            )}
          </div>
          <div className="grid gap-x-5 gap-y-9 sm:grid-cols-3">
            {sameType.map((o) => (
              <PreviewCard key={o.id} entry={o} />
            ))}
          </div>
        </section>
      )}
      {others.length > 0 && (
        <section className="mt-20" aria-labelledby="more">
          <div className="mb-6 flex items-center justify-between gap-4">
            <h2 id="more" className="text-2xl font-semibold tracking-[-0.03em]">
              More from {e.library}
            </h2>
            <Link to="/libraries/$slug" params={{ slug: e.lib }} className={button("ghost", "sm")}>
              See all
              <Icon name="arrowRight" size={14} />
            </Link>
          </div>
          <div className="grid gap-x-5 gap-y-9 sm:grid-cols-3">
            {others.map((o) => (
              <PreviewCard key={o.id} entry={o} showLibrary={false} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
