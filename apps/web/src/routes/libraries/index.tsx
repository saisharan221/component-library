import { createFileRoute } from "@tanstack/react-router";
import { seo } from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";

export const Route = createFileRoute("/libraries/")({
  head: () =>
    seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: "UI component libraries",
      description: "A directory of open-source UI component libraries.",
      path: "/libraries",
    }),
  component: LibrariesIndex,
});

function LibrariesIndex() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="text-3xl font-semibold">Libraries</h1>
      <p className="mt-2 text-fg-muted">
        The library directory will be served from <code>@cc/db</code> once data is migrated.
      </p>
    </div>
  );
}
