import { compareSearchSchema, typeLabel } from "@cc/core";
import { Badge } from "@cc/ui";
import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { breadcrumbJsonLd, encodePathSegment, jsonLdScript, seo } from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";

// Keep canonical URLs clean: default-valued params are omitted from the URL.
const SEARCH_DEFAULTS = compareSearchSchema.parse({});

export const Route = createFileRoute("/compare/$type")({
  validateSearch: compareSearchSchema,
  search: { middlewares: [stripSearchParams(SEARCH_DEFAULTS)] },
  head: ({ params }) => {
    const label = typeLabel(params.type);
    const path = `/compare/${encodePathSegment(params.type)}`;
    return {
      ...seo({
        siteUrl: site.SITE_URL,
        siteName: site.SITE_NAME,
        title: `${label} components compared`,
        description: `Compare ${label.toLowerCase()} components across open-source UI libraries.`,
        path,
      }),
      scripts: [
        jsonLdScript(
          breadcrumbJsonLd(site.SITE_URL, [
            { name: "Compare", path: "/compare" },
            { name: label, path },
          ]),
        ),
      ],
    };
  },
  component: CompareType,
});

function CompareType() {
  const { type } = Route.useParams();
  const search = Route.useSearch();
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="text-3xl font-semibold">{typeLabel(type)}</h1>
      <div className="mt-3 flex flex-wrap gap-2">
        <Badge>view: {search.view}</Badge>
        <Badge>mode: {search.mode}</Badge>
        <Badge>filter: {search.filter}</Badge>
      </div>
      <p className="mt-6 text-fg-muted">Preview grid lands with the data migration.</p>
    </div>
  );
}
