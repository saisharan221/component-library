import { THEME_COLOR } from "@cc/ui";
import { ClerkProvider } from "@clerk/tanstack-react-start";
import { createRootRoute, HeadContent, Link, Outlet, Scripts } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import type { ReactNode } from "react";
import { AuthControls } from "../components/AuthControls.tsx";
import { CommandMenu, SearchTrigger } from "../components/CommandMenu.tsx";
import { Logo, Mark } from "../components/Logo.tsx";
import { ShortlistButton } from "../components/ShortlistButton.tsx";
import { ShortlistTray } from "../components/ShortlistTray.tsx";
import { THEME_BOOT_SCRIPT, ThemeToggle } from "../components/ThemeToggle.tsx";
import { Toaster } from "../components/Toaster.tsx";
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
      { name: "theme-color", content: THEME_COLOR },
      { title: site.SITE_NAME },
      { name: "description", content: site.SITE_TAGLINE },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: site.PREVIEW_ORIGIN },
    ],
    scripts: [
      // Apply the stored light/dark choice before first paint (dark is the default).
      { children: THEME_BOOT_SCRIPT },
      jsonLdScript(webSiteJsonLd(site.SITE_URL, site.SITE_NAME, site.SITE_TAGLINE)),
    ],
  }),
  component: RootComponent,
});

function RootComponent() {
  const { clerkPublishableKey } = Route.useLoaderData();
  const app = (
    <RootDocument clerkEnabled={Boolean(clerkPublishableKey)}>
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
  { to: "/submit", label: "Submit" },
] as const;

function RootDocument({ children, clerkEnabled }: { children: ReactNode; clerkEnabled: boolean }) {
  return (
    // The theme boot script sets data-theme before hydration.
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="overflow-x-clip">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-full focus:bg-surface-2 focus:px-4 focus:py-2"
        >
          Skip to content
        </a>
        <div className="flex min-h-dvh flex-col">
          <header className="sticky top-0 z-40 h-[var(--header-h)] bg-bg/85 backdrop-blur-xl">
            <nav className="frame flex h-full items-center gap-6" aria-label="Main">
              <Logo />
              <ul className="flex gap-1 text-sm max-md:hidden">
                {NAV.map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      className="rounded-full px-3 py-2 text-fg-muted transition-colors hover:text-fg"
                      activeProps={{ className: "text-fg" }}
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="ml-auto flex items-center gap-1.5">
                <SearchTrigger className="mr-1.5" />
                <ShortlistButton />
                <ThemeToggle />
                <AuthControls clerkEnabled={clerkEnabled} />
              </div>
            </nav>
          </header>
          <main id="main" className="flex-1">
            {children}
          </main>
          <footer className="mt-32 bg-bg-raised">
            <div className="frame flex flex-wrap items-center gap-x-6 gap-y-3 py-10 text-sm text-fg-subtle">
              <span className="flex items-center gap-2 text-fg-muted">
                <Mark size={16} className="text-fg" />© {new Date().getFullYear()} {site.SITE_NAME}
              </span>
              <nav className="flex flex-wrap gap-x-5 gap-y-2 md:hidden" aria-label="Footer">
                {NAV.map((item) => (
                  <Link key={item.to} to={item.to} className="hover:text-fg">
                    {item.label}
                  </Link>
                ))}
              </nav>
              <span className="ml-auto flex gap-5">
                <Link to="/submit" search={{ kind: "opt_out" }} className="hover:text-fg">
                  Opt out
                </Link>
                <a href="/llms.txt" className="hover:text-fg">
                  llms.txt
                </a>
                <a href="/sitemap.xml" className="hover:text-fg">
                  Sitemap
                </a>
              </span>
            </div>
          </footer>
        </div>
        <CommandMenu />
        <ShortlistTray />
        <Toaster />
        <Scripts />
      </body>
    </html>
  );
}
