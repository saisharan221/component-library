// Layout for every /compare page: the type sidebar (desktop) beside the page.
import { createFileRoute } from "@tanstack/react-router";
import { CatalogShell } from "../../components/CatalogSidebar.tsx";
import { fetchCatalogNav } from "../../lib/catalog.functions.ts";

export const Route = createFileRoute("/compare")({
  // The list barely changes; keep it across navigations between types.
  staleTime: 5 * 60_000,
  loader: () => fetchCatalogNav(),
  component: CompareLayout,
});

function CompareLayout() {
  const { types } = Route.useLoaderData();
  return <CatalogShell mode="compare" types={types} />;
}
