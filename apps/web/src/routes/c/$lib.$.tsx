import { humanizeSlug } from "@cc/core";
import { createFileRoute } from "@tanstack/react-router";
import {
  encodePathSegment,
  encodeSplatPath,
  jsonLdScript,
  seo,
  softwareSourceCodeJsonLd,
} from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";

/** `/c/<lib>/<item>` — item names may be nested (e.g. `/c/lib/forms/date-picker`). */
export const Route = createFileRoute("/c/$lib/$")({
  head: ({ params }) => {
    const item = params._splat ?? "";
    const name = humanizeSlug(item.split("/").pop() ?? item);
    const encodedItem = encodeSplatPath(item);
    const path = encodedItem
      ? `/c/${encodePathSegment(params.lib)}/${encodedItem}`
      : `/c/${encodePathSegment(params.lib)}`;
    return {
      ...seo({
        siteUrl: site.SITE_URL,
        siteName: site.SITE_NAME,
        title: `${name} by ${humanizeSlug(params.lib)}`,
        path,
      }),
      scripts: [jsonLdScript(softwareSourceCodeJsonLd(site.SITE_URL, { name, path }))],
    };
  },
  component: ComponentDetail,
});

function ComponentDetail() {
  const { lib, _splat } = Route.useParams();
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <p className="text-sm text-fg-subtle">{lib}</p>
      <h1 className="text-3xl font-semibold">{_splat}</h1>
      <p className="mt-2 text-fg-muted">
        Preview, install command and credits for <code>{`${lib}/${_splat}`}</code> will render here.
      </p>
    </div>
  );
}
