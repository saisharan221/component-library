import { createFileRoute, type SearchSchemaInput, useLoaderData } from "@tanstack/react-router";
import { useCallback } from "react";
import { PublicShortlistView, ShortlistView } from "../components/ShortlistView.tsx";
import { seo } from "../lib/seo.ts";
import { site } from "../lib/site.ts";

interface ShortlistSearch {
  /** Comma-separated preview ids (`lib/item,lib/item`). */
  items?: string;
  /** Slug of a public, account-saved shortlist. */
  list?: string;
}

export const Route = createFileRoute("/shortlist")({
  validateSearch: (search: Record<string, unknown> & SearchSchemaInput): ShortlistSearch => ({
    ...(typeof search.items === "string" && search.items
      ? { items: search.items.slice(0, 8000) }
      : {}),
    ...(typeof search.list === "string" && search.list ? { list: search.list.slice(0, 120) } : {}),
  }),
  head: () => {
    const base = seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: "Your shortlist",
      description: "The components you starred, side by side.",
      path: "/shortlist",
    });
    return { ...base, meta: [...base.meta, { name: "robots", content: "noindex" }] };
  },
  component: Shortlist,
});

function Shortlist() {
  const { items, list } = Route.useSearch();
  const { clerkPublishableKey } = useLoaderData({ from: "__root__" });
  const navigate = Route.useNavigate();
  const onItemsChange = useCallback(
    (ids: string[]) =>
      navigate({
        search: (prev) => ({ ...prev, items: ids.length ? ids.join(",") : undefined }),
        replace: true,
        resetScroll: false,
      }),
    [navigate],
  );
  return (
    <div className="frame pt-14">
      <p className="meta-label">Shortlist</p>
      <h1 className="mt-3 mb-10 text-5xl leading-none font-medium tracking-[-0.045em]">
        {list ? "Shared shortlist" : "Your shortlist"}
      </h1>
      {list ? (
        <PublicShortlistView slug={list} />
      ) : (
        <ShortlistView
          items={items}
          clerkEnabled={Boolean(clerkPublishableKey)}
          onItemsChange={onItemsChange}
        />
      )}
    </div>
  );
}
