import { createFileRoute } from "@tanstack/react-router";
import { searchCatalog } from "../../lib/catalog.server.ts";

export const Route = createFileRoute("/api/search")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 64);
        const results = q ? await searchCatalog(q) : [];
        return Response.json(
          { q, results },
          {
            headers: {
              "cache-control": q ? "public, max-age=60, s-maxage=300" : "no-store",
            },
          },
        );
      },
    },
  },
});
