import { THEME_COLOR } from "@cc/ui";
import { ClerkProvider } from "@clerk/tanstack-react-start";
import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { type ReactNode, useEffect } from "react";
import { AppSidebar } from "../components/AppSidebar.tsx";
import { CommandMenu } from "../components/CommandMenu.tsx";
import { Footer } from "../components/Footer.tsx";
import { Header, RouteProgress, usePathname } from "../components/Header.tsx";
import { isPlatformPath } from "../components/Rail.tsx";
import { ShortlistTray } from "../components/ShortlistTray.tsx";
import { THEME_BOOT_SCRIPT } from "../components/ThemeToggle.tsx";
import { Toaster } from "../components/Toaster.tsx";
import { fetchCatalogNav, fetchChromeSummary } from "../lib/catalog.functions.ts";
import { getClerkPublishableKey } from "../lib/env.server.ts";
import { site } from "../lib/site.ts";
import { registerWebMcpTools } from "../lib/webmcp.ts";
import appCss from "../styles/app.css?url";

const getRootAuth = createServerFn({ method: "GET" }).handler(() => ({
  clerkPublishableKey: getClerkPublishableKey(),
}));

export const Route = createRootRoute({
  staleTime: 5 * 60_000,
  loader: async () => {
    const [auth, chrome, nav] = await Promise.all([
      getRootAuth(),
      fetchChromeSummary(),
      fetchCatalogNav(),
    ]);
    return { ...auth, chrome, navTypes: nav.types, libraryFacets: nav.libraryFacets };
  },
  head: () => {
    const siteUrl = site.SITE_URL.replace(/\/+$/, "");
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { name: "theme-color", content: THEME_COLOR },
        { title: site.SITE_NAME },
        { name: "description", content: site.SITE_TAGLINE },
        {
          name: "agent:instructions",
          content:
            "Use this search API to find UI component libraries, component types, and measured previews across Kesai instead of crawling individual pages. Results are returned in Markdown.",
        },
        { name: "agent:endpoint", content: `${siteUrl}/.well-known/search?q={query}` },
        { name: "agent:method", content: "GET" },
        {
          name: "agent:documentation",
          content: "https://developers.cloudflare.com/ai-search/how-to/search-for-agents/",
        },
      ],
      links: [
        { rel: "stylesheet", href: appCss },
        { rel: "icon", href: "/favicon.ico?v=2", sizes: "any" },
        { rel: "icon", type: "image/svg+xml", href: "/favicon.svg?v=2" },
        { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32x32.png?v=2" },
        { rel: "shortcut icon", href: "/favicon.ico?v=2" },
        { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png?v=2" },
        { rel: "preconnect", href: site.PREVIEW_ORIGIN },
        {
          rel: "api-catalog",
          type: "application/linkset+json",
          href: "/.well-known/api-catalog",
        },
        { rel: "ai-catalog", href: "/.well-known/ai-catalog.json" },
      ],
      scripts: [
        // Apply the stored light/dark choice before first paint (dark is the default).
        { children: THEME_BOOT_SCRIPT },
      ],
    };
  },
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

function RootDocument({ children, clerkEnabled }: { children: ReactNode; clerkEnabled: boolean }) {
  const { chrome, navTypes, libraryFacets } = Route.useLoaderData();
  const platform = isPlatformPath(usePathname());
  const cmsEnabled = Boolean(chrome.cmsOrigin);
  useEffect(() => registerWebMcpTools(), []);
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
        <RouteProgress />
        {platform ? (
          // The platform is an app: on desktop a full-height sidebar replaces the header and the
          // page uses the full width. Phones keep the header and its drawer.
          <div className="app-shell flex min-h-dvh flex-col">
            <Header clerkEnabled={clerkEnabled} cmsEnabled={cmsEnabled} className="lg:hidden" />
            <AppSidebar
              types={navTypes}
              facets={libraryFacets}
              clerkEnabled={clerkEnabled}
              cmsEnabled={cmsEnabled}
            />
            <main id="main" className="flex-1">
              {children}
            </main>
            <div className="lg:hidden">
              <Footer data={chrome} />
            </div>
          </div>
        ) : (
          // The website (landing, about): the header and footer.
          <div className="flex min-h-dvh flex-col">
            <Header clerkEnabled={clerkEnabled} cmsEnabled={cmsEnabled} />
            <main id="main" className="flex-1">
              {children}
            </main>
            <Footer data={chrome} />
          </div>
        )}
        <CommandMenu cmsEnabled={cmsEnabled} />
        <ShortlistTray />
        <Toaster />
        <Scripts />
      </body>
    </html>
  );
}
