import { Card } from "@cc/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { seo } from "../lib/seo.ts";
import { site } from "../lib/site.ts";

export const Route = createFileRoute("/")({
  head: () =>
    seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: site.SITE_NAME,
      description: site.SITE_TAGLINE,
    }),
  component: Home,
});

const SECTIONS = [
  { to: "/compare", title: "Compare", body: "Live previews of one component type, side by side." },
  { to: "/libraries", title: "Libraries", body: "Browse open-source UI component libraries." },
  { to: "/shortlist", title: "Shortlist", body: "Save the components you're considering." },
] as const;

function Home() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">{site.SITE_NAME}</h1>
      <p className="mt-3 max-w-2xl text-lg text-fg-muted">{site.SITE_TAGLINE}</p>
      <div className="mt-10 grid gap-4 sm:grid-cols-3">
        {SECTIONS.map((section) => (
          <Link key={section.to} to={section.to}>
            <Card className="h-full hover:border-accent">
              <h2 className="font-medium">{section.title}</h2>
              <p className="mt-1 text-sm text-fg-muted">{section.body}</p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
