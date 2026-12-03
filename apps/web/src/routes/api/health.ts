import { createFileRoute } from "@tanstack/react-router";
import { isDbConfigured } from "../../lib/db.server.ts";
import { getClerkStatus, serverEnv } from "../../lib/env.server.ts";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: () => {
        const env = serverEnv();
        const authStatus = getClerkStatus(env);
        const webflowConfigured = Boolean(env.WEBFLOW_API_TOKEN && env.WEBFLOW_COLLECTION_ID);
        const cmsProvider = webflowConfigured ? "webflow" : env.CMS_ORIGIN ? "wordpress" : null;
        return Response.json(
          {
            ok: true,
            dbConfigured: isDbConfigured(),
            authConfigured: authStatus === "enabled",
            authStatus,
            cmsConfigured: Boolean(cmsProvider),
            cmsProvider,
          },
          { headers: { "cache-control": "no-store" } },
        );
      },
    },
  },
});
