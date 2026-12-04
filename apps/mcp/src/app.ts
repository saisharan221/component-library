// Kesai MCP on Cloudflare Workers (app factory; index.ts is the Worker entry): a stateless Streamable HTTP endpoint at `/mcp`.
// Every POST builds a fresh McpServer + transport, answers in JSON (no SSE) and closes both, so
// no state is ever shared between requests or isolates.
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import {
  type AgentTokenLookup,
  buildAuthorizationServerFallback,
  buildProtectedResourceMetadata,
  buildWwwAuthenticateHeader,
  createDbAgentTokenLookup,
  extractBearerToken,
  isAgentBearerToken,
  protectedResourceMetadataUrl,
  verifyAgentBearerToken,
  verifyClerkBearerToken,
} from "./auth.ts";
import { type CatalogProvider, createDbCatalog } from "./data.ts";
import { AUDIT_PATH } from "./design/audit.ts";
import { auditScriptResponse } from "./design/tools.ts";
import {
  clerkAuthConfig,
  connectionString,
  type Env,
  isAllowedOrigin,
  isLoopbackHost,
  siteConfig,
} from "./env.ts";
import {
  createMcpServer,
  PROMPT_NAMES,
  RESOURCE_URIS,
  SERVER_VERSION,
  TOOL_NAMES,
} from "./server.ts";
import { createDbSites, type SitesProvider } from "./sites.ts";

export interface AppOptions {
  /** Catalog factory (defaults to Postgres via Hyperdrive / DATABASE_URL). */
  catalog?: (env: Env) => CatalogProvider;
  /** Site teardown factory (defaults to Postgres, like the catalog). */
  sites?: (env: Env) => SitesProvider;
  /** `fetch` used for source bundles on the preview origin (tests). */
  fetch?: typeof fetch;
  /** `fetch` used for Clerk JWKS / OAuth verification calls (tests). */
  authFetch?: typeof fetch;
  /** Lookup for Kesai Auth.md autonomous agent tokens (`ksm_...`). Defaults to Postgres. */
  agentTokenLookup?: (env: Env) => AgentTokenLookup | null;
}

export const MCP_PATH = "/mcp";
const MAX_BODY_BYTES = 256 * 1024;

const jsonRpcError = (code: number, message: string) => ({
  jsonrpc: "2.0" as const,
  error: { code, message },
  id: null,
});

function isJsonContentType(contentType: string | undefined): boolean {
  if (!contentType) return false;
  const mediaType = contentType.split(";", 1)[0]?.trim().toLowerCase();
  return mediaType === "application/json";
}

/** Public `/mcp` URL for setup snippets: always https except on localhost. */
export function publicEndpoint(requestUrl: string): string {
  const url = new URL(MCP_PATH, requestUrl);
  if (!isLoopbackHost(url.hostname)) url.protocol = "https:";
  return url.toString();
}

const REGISTRY_DESCRIPTION =
  "Search, compare, and fetch measured open-source UI components with source and credit.";

/** Registry `server.json` document. Description stays within the schema's 100-character limit. */
export function buildServerCard(env: Env, requestUrl: string) {
  const site = siteConfig(env);
  const endpoint = publicEndpoint(requestUrl);
  const auth = clerkAuthConfig(env);
  return {
    $schema: "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
    name: "dev.kesai/mcp",
    title: "Kesai MCP",
    version: SERVER_VERSION,
    description: REGISTRY_DESCRIPTION,
    websiteUrl: site.siteUrl,
    repository: {
      url: "https://github.com/saisharan221/kesai",
      source: "github",
      subfolder: "apps/mcp",
    },
    remotes: [{ type: "streamable-http" as const, url: endpoint }],
    authentication: auth
      ? {
          required: true,
          type: "oauth2" as const,
          authorizationServers: [auth.issuer],
          protectedResourceMetadata: protectedResourceMetadataUrl(requestUrl),
        }
      : { required: false },
    capabilities: { tools: true, resources: true, prompts: true },
    tools: TOOL_NAMES,
    resources: RESOURCE_URIS,
    prompts: PROMPT_NAMES,
  };
}

function isProductionHttps(requestUrl: string): boolean {
  try {
    const url = new URL(requestUrl);
    return (
      url.protocol === "https:" &&
      (url.hostname === "kesai.dev" || url.hostname.endsWith(".kesai.dev"))
    );
  } catch {
    return false;
  }
}

export function createApp(options: AppOptions = {}) {
  const makeCatalog = options.catalog ?? createDbCatalog;
  const makeSites = options.sites ?? createDbSites;
  const makeAgentTokenLookup = options.agentTokenLookup ?? createDbAgentTokenLookup;
  const app = new Hono<{ Bindings: Env }>();

  // Security headers on every response, including errors. HSTS only on the public HTTPS host
  // so `wrangler dev` on http://localhost is not pinned.
  app.use("*", async (c, next) => {
    await next();
    if (isProductionHttps(c.req.url)) {
      c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Referrer-Policy", "no-referrer");
    c.header("X-Frame-Options", "DENY");
    c.header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  });

  // Public discovery and health endpoints may be fetched from any origin.
  const publicCors = cors({
    origin: "*",
    allowMethods: ["GET", "OPTIONS"],
    maxAge: 86400,
  });
  app.use("/", publicCors);
  app.use("/health", publicCors);
  app.use("/server.json", publicCors);
  app.use("/.well-known/mcp/server-card.json", publicCors);
  app.use("/.well-known/oauth-protected-resource", publicCors);
  app.use("/.well-known/oauth-protected-resource/*", publicCors);
  app.use("/.well-known/oauth-authorization-server", publicCors);

  // Per MCP Streamable HTTP transport spec: validate `Origin` before CORS preflight or routing,
  // returning HTTP 403 for any present, disallowed browser origin while allowing native clients
  // that omit `Origin`.
  app.use(MCP_PATH, async (c, next) => {
    const origin = c.req.header("origin");
    if (origin !== undefined && !isAllowedOrigin(origin, c.env, c.req.url)) {
      return c.json(jsonRpcError(-32000, "Forbidden: Origin not allowed."), 403, {
        Vary: "Origin",
      });
    }
    return next();
  });

  app.use(
    MCP_PATH,
    cors({
      origin: (origin, c) => (origin && isAllowedOrigin(origin, c.env, c.req.url) ? origin : ""),
      allowMethods: ["POST", "OPTIONS"],
      allowHeaders: [
        "Authorization",
        "Content-Type",
        "Accept",
        "Mcp-Session-Id",
        "Mcp-Protocol-Version",
      ],
      exposeHeaders: ["Mcp-Session-Id", "WWW-Authenticate"],
      maxAge: 86400,
    }),
  );

  app.get("/", (c) => {
    const site = siteConfig(c.env);
    const endpoint = publicEndpoint(c.req.url);
    const auth = clerkAuthConfig(c.env);
    return c.json(
      {
        name: "Kesai MCP",
        version: SERVER_VERSION,
        description:
          "Remote MCP server for Kesai: search, compare and fetch measured open-source UI components (size, primitives, licence, install command, source with credit).",
        endpoint: MCP_PATH,
        url: endpoint,
        transport: "streamable-http (stateless, JSON responses)",
        authentication: auth
          ? {
              required: true,
              type: "oauth2",
              authorizationServer: auth.issuer,
              protectedResourceMetadata: protectedResourceMetadataUrl(c.req.url),
              docs: `${site.siteUrl}/auth.md`,
            }
          : { required: false },
        siteUrl: site.siteUrl,
        setup: {
          claudeCode: `claude mcp add --transport http kesai ${endpoint}`,
          json: { mcpServers: { kesai: { type: "http", url: endpoint } } },
        },
        tools: TOOL_NAMES,
        resources: RESOURCE_URIS,
        prompts: PROMPT_NAMES,
      },
      200,
      { "cache-control": "public, max-age=300" },
    );
  });

  app.get("/server.json", (c) =>
    c.json(buildServerCard(c.env, c.req.url), 200, { "cache-control": "public, max-age=300" }),
  );
  app.get("/.well-known/mcp/server-card.json", (c) =>
    c.json(buildServerCard(c.env, c.req.url), 200, { "cache-control": "public, max-age=300" }),
  );

  const serveProtectedResource = (c: {
    env: Env;
    req: { url: string };
    json: (body: unknown, status: 200 | 404, headers?: Record<string, string>) => Response;
  }) => {
    const auth = clerkAuthConfig(c.env);
    if (!auth) {
      return c.json({ error: "OAuth authentication is not enabled on this instance." }, 404);
    }
    const site = siteConfig(c.env);
    return c.json(
      buildProtectedResourceMetadata(publicEndpoint(c.req.url), auth.issuer, site.siteUrl),
      200,
      { "cache-control": "public, max-age=300" },
    );
  };
  app.get("/.well-known/oauth-protected-resource", (c) => serveProtectedResource(c));
  app.get("/.well-known/oauth-protected-resource/mcp", (c) => serveProtectedResource(c));

  app.get("/.well-known/oauth-authorization-server", async (c) => {
    const auth = clerkAuthConfig(c.env);
    if (!auth) {
      return c.json({ error: "OAuth authentication is not enabled on this instance." }, 404);
    }
    const fetchFn = options.authFetch ?? globalThis.fetch;
    try {
      const upstream = await fetchFn(`${auth.issuer}/.well-known/oauth-authorization-server`, {
        headers: { accept: "application/json" },
      });
      if (upstream.ok) {
        const body = await upstream.json();
        return c.json(body, 200, { "cache-control": "public, max-age=300" });
      }
    } catch {
      // Fall back to static Clerk OAuth 2.1 metadata if upstream fetch fails.
    }
    return c.json(buildAuthorizationServerFallback(auth.issuer), 200, {
      "cache-control": "public, max-age=300",
    });
  });

  app.get(AUDIT_PATH, () => auditScriptResponse());

  app.get("/health", (c) =>
    c.json(
      {
        ok: true,
        service: "kesai-mcp",
        dbConfigured: connectionString(c.env) !== null,
        authRequired: clerkAuthConfig(c.env) !== null,
      },
      200,
      { "cache-control": "no-store" },
    ),
  );

  app.on(["GET", "DELETE"], MCP_PATH, (c) =>
    // Stateless server: no standalone SSE stream (GET) and no sessions to terminate (DELETE).
    c.json(
      jsonRpcError(-32000, "Method not allowed: this stateless server only accepts POST."),
      405,
      {
        Allow: "POST, OPTIONS",
      },
    ),
  );

  app.post(
    MCP_PATH,
    // Check IP rate limit BEFORE auth verification or reading any request body.
    async (c, next) => {
      const limiter = c.env?.MCP_RATE_LIMITER;
      if (limiter) {
        const key = c.req.header("cf-connecting-ip") ?? "unknown";
        const { success } = await limiter.limit({ key });
        if (!success) {
          return c.json(jsonRpcError(-32000, "Rate limit exceeded. Retry in 60 seconds."), 429, {
            "Retry-After": "60",
          });
        }
      }
      return next();
    },
    // Enforce Clerk OAuth 2.1 / Bearer token auth when CLERK_ISSUER is configured.
    async (c, next) => {
      const auth = clerkAuthConfig(c.env);
      if (!auth) return next();
      const token = extractBearerToken(c.req.header("authorization"));
      if (!token) {
        return c.json(
          jsonRpcError(
            -32001,
            "Unauthorized: Sign in to Kesai via OAuth 2.1 (Bearer token required).",
          ),
          401,
          {
            "WWW-Authenticate": buildWwwAuthenticateHeader(c.req.url),
            "Cache-Control": "no-store",
          },
        );
      }
      const site = siteConfig(c.env);
      const verified = isAgentBearerToken(token)
        ? await verifyAgentBearerToken(token, makeAgentTokenLookup(c.env))
        : await verifyClerkBearerToken(
            token,
            auth,
            publicEndpoint(c.req.url),
            site.siteUrl,
            options.authFetch ?? globalThis.fetch,
          );
      if (!verified.ok) {
        return c.json(jsonRpcError(-32001, `Unauthorized: ${verified.description}`), 401, {
          "WWW-Authenticate": buildWwwAuthenticateHeader(
            c.req.url,
            verified.error,
            verified.description,
          ),
          "Cache-Control": "no-store",
        });
      }
      return next();
    },
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: (c) => c.json(jsonRpcError(-32600, "Request body too large."), 413),
    }),
    async (c) => {
      const acceptHeader = c.req.header("accept");
      if (
        !acceptHeader?.includes("application/json") ||
        !acceptHeader.includes("text/event-stream")
      ) {
        return c.json(
          jsonRpcError(
            -32000,
            "Not Acceptable: Client must accept both application/json and text/event-stream",
          ),
          406,
        );
      }
      if (!isJsonContentType(c.req.header("content-type"))) {
        return c.json(
          jsonRpcError(-32000, "Unsupported Media Type: Content-Type must be application/json"),
          415,
        );
      }

      // Parse the size-limited JSON body once and reject JSON-RPC batch arrays (Streamable HTTP
      // 2025-11-25 specifies one message per POST, so one rate-limit unit bounds one call).
      let parsedBody: unknown;
      try {
        parsedBody = JSON.parse(await c.req.text());
      } catch {
        return c.json(jsonRpcError(-32700, "Parse error: Invalid JSON"), 400);
      }
      if (Array.isArray(parsedBody)) {
        return c.json(
          jsonRpcError(-32600, "Invalid Request: JSON-RPC batching is not supported."),
          400,
        );
      }

      const server = createMcpServer({
        catalog: makeCatalog(c.env),
        sites: makeSites(c.env),
        site: siteConfig(c.env),
        auditUrl: new URL(AUDIT_PATH, publicEndpoint(c.req.url)).toString(),
        fetch: options.fetch,
      });
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      try {
        await server.connect(transport);
        return await transport.handleRequest(c.req.raw, { parsedBody });
      } finally {
        // JSON mode resolves only once every response is ready, so closing here is safe.
        await server.close();
      }
    },
  );

  app.all(MCP_PATH, (c) =>
    c.json(jsonRpcError(-32000, "Method not allowed."), 405, { Allow: "POST, OPTIONS" }),
  );

  app.notFound((c) => c.json({ error: "Not found", endpoint: MCP_PATH }, 404));
  app.onError((error, c) => {
    console.error("[mcp] unhandled error", error);
    return c.json(jsonRpcError(-32603, "Internal server error."), 500);
  });

  return app;
}
