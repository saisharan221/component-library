import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen.ts";

export function getRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: "intent",
    // Loader data stays fresh for a minute: an intent-preloaded route renders from cache on click,
    // and Back/Forward reuse what was already loaded instead of refetching on every navigation.
    defaultStaleTime: 60_000,
    defaultPreloadStaleTime: 60_000,
    defaultNotFoundComponent: () => (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-2xl font-semibold">Not found</h1>
        <p className="mt-2 text-fg-muted">That page doesn&apos;t exist.</p>
      </div>
    ),
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
