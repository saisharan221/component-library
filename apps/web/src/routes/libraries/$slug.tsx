import { humanizeSlug } from "@cc/core";
import { createFileRoute } from "@tanstack/react-router";
import { breadcrumbJsonLd, encodePathSegment, jsonLdScript, seo } from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";

export const Route = createFileRoute("/libraries/$slug")({
  head: ({ params }) => {
    const name = humanizeSlug(params.slug);
    const path = `/libraries/${encodePathSegment(params.slug)}`;
    return {
      ...seo({ siteUrl: site.SITE_URL, siteName: site.SITE_NAME, title: name, path }),
      scripts: [
        jsonLdScript(
          breadcrumbJsonLd(site.SITE_URL, [
            { name: "Libraries", path: "/libraries" },
            { name, path },
          ]),
        ),
      ],
    };
  },
  component: LibraryDetail,
});

function LibraryDetail() {
  const { slug } = Route.useParams();
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="text-3xl font-semibold">{humanizeSlug(slug)}</h1>
      <p className="mt-2 text-fg-muted">Library details and components will render here.</p>
    </div>
  );
}
