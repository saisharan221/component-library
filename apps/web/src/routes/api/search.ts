import { env as cfEnv } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { searchCatalog } from "../../lib/catalog.server.ts";
import { rateLimitExceeded, rateLimitedResponse } from "../../lib/rate-limit.ts";

export const Route = createFileRoute("/api/search")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        // Before any catalog read. 60 requests / 60s per IP (Workers Rate Limiting).
        if (await rateLimitExceeded(cfEnv.SEARCH_RATE_LIMITER, request)) {
          return rateLimitedResponse("Rate limit exceeded. Retry in 60 seconds.");
        }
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
