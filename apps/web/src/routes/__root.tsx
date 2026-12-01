import { ClerkProvider } from "@clerk/tanstack-react-start";
import { createRootRoute, HeadContent, Link, Outlet, Scripts } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import type { ReactNode } from "react";
import { getClerkPublishableKey } from "../lib/env.server.ts";
import { jsonLdScript, webSiteJsonLd } from "../lib/seo.ts";
import { site } from "../lib/site.ts";
import appCss from "../styles/app.css?url";

const getRootAuth = createServerFn({ method: "GET" }).handler(() => ({
  clerkPublishableKey: getClerkPublishableKey(),
}));

export const Route = createRootRoute({
  loader: () => getRootAuth(),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: site.SITE_NAME },
      { name: "description", content: site.SITE_TAGLINE },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
    scripts: [jsonLdScript(webSiteJsonLd(site.SITE_URL, site.SITE_NAME, site.SITE_TAGLINE))],
  }),
  component: RootComponent,
});

function RootComponent() {
  const { clerkPublishableKey } = Route.useLoaderData();
  const app = (
    <RootDocument>
      <Outlet />
    </RootDocument>
  );
  return clerkPublishableKey ? (
    <ClerkProvider publishableKey={clerkPublishableKey}>{app}</ClerkProvider>
  ) : (
    app
  );
}

const NAV = [
  { to: "/compare", label: "Compare" },
  { to: "/libraries", label: "Libraries" },
  { to: "/shortlist", label: "Shortlist" },
] as const;

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <div className="flex min-h-dvh flex-col">
          <header className="border-b border-border">
            <nav className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
              <Link to="/" className="font-semibold">
                {site.SITE_NAME}
              </Link>
              <ul className="flex gap-4 text-sm">
                {NAV.map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      className="text-fg-muted hover:text-fg"
                      activeProps={{ className: "text-fg" }}
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </header>
          <main className="flex-1">{children}</main>
          <footer className="border-t border-border">
            <div className="mx-auto flex max-w-6xl flex-wrap gap-4 px-4 py-6 text-sm text-fg-subtle">
              <span>
                © {new Date().getFullYear()} {site.SITE_NAME}
              </span>
              <a href="/llms.txt" className="hover:text-fg">
                llms.txt
              </a>
              <a href="/sitemap.xml" className="hover:text-fg">
                Sitemap
              </a>
            </div>
          </footer>
        </div>
        <Scripts />
      </body>
    </html>
  );
}
