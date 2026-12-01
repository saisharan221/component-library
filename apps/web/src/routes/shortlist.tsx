import { createFileRoute } from "@tanstack/react-router";
import { seo } from "../lib/seo.ts";
import { site } from "../lib/site.ts";

export const Route = createFileRoute("/shortlist")({
  head: () => ({
    ...seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: "Your shortlist",
      path: "/shortlist",
    }),
    meta: [{ title: `Your shortlist · ${site.SITE_NAME}` }, { name: "robots", content: "noindex" }],
  }),
  component: Shortlist,
});

function Shortlist() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="text-3xl font-semibold">Shortlist</h1>
      <p className="mt-2 text-fg-muted">
        Signed-in users will save and share component shortlists here (Clerk + <code>@cc/db</code>
        ).
      </p>
    </div>
  );
}
