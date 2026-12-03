// Layout for every /components page: the type sidebar (desktop) beside the page.
import { createFileRoute } from "@tanstack/react-router";
import { CatalogShell } from "../../components/CatalogSidebar.tsx";
import { fetchCatalogNav } from "../../lib/catalog.functions.ts";

export const Route = createFileRoute("/components")({
  // The list barely changes; keep it across navigations between types.
  staleTime: 5 * 60_000,
  loader: () => fetchCatalogNav(),
  component: ComponentsLayout,
});

function ComponentsLayout() {
  const { types } = Route.useLoaderData();
  return <CatalogShell mode="components" types={types} />;
}
