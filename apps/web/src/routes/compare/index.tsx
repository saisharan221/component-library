import { createFileRoute } from "@tanstack/react-router";
import { seo } from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";

export const Route = createFileRoute("/compare/")({
  head: () =>
    seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: "Compare components",
      description: "Pick a component type to compare live previews across libraries.",
      path: "/compare",
    }),
  component: CompareIndex,
});

function CompareIndex() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="text-3xl font-semibold">Compare components</h1>
      <p className="mt-2 text-fg-muted">
        Component types will be listed here from <code>compare_sets</code> once data is migrated.
      </p>
    </div>
  );
}
