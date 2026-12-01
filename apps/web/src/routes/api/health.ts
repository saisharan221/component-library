import { createFileRoute } from "@tanstack/react-router";
import { isDbConfigured } from "../../lib/db.server.ts";
import { getClerkStatus, serverEnv } from "../../lib/env.server.ts";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: () => {
        const env = serverEnv();
        const authStatus = getClerkStatus(env);
        return Response.json(
          {
            ok: true,
            dbConfigured: isDbConfigured(),
            authConfigured: authStatus === "enabled",
            authStatus,
            cmsConfigured: Boolean(env.CMS_ORIGIN),
          },
          { headers: { "cache-control": "no-store" } },
        );
      },
    },
  },
});
