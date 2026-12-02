// Kesai MCP on Cloudflare Workers (app factory; index.ts is the Worker entry): a stateless Streamable HTTP endpoint at `/mcp`.
// Every POST builds a fresh McpServer + transport, answers in JSON (no SSE) and closes both, so
// no state is ever shared between requests or isolates.
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { type CatalogProvider, createDbCatalog } from "./data.ts";
import { connectionString, type Env, isAllowedOrigin, isLoopbackHost, siteConfig } from "./env.ts";
import {
  createMcpServer,
  PROMPT_NAMES,
  RESOURCE_URIS,
  SERVER_VERSION,
  TOOL_NAMES,
} from "./server.ts";

export interface AppOptions {
  /** Catalog factory (defaults to Postgres via Hyperdrive / DATABASE_URL). */
  catalog?: (env: Env) => CatalogProvider;
  /** `fetch` used for source bundles on the preview origin (tests). */
  fetch?: typeof fetch;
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

export function createApp(options: AppOptions = {}) {
  const makeCatalog = options.catalog ?? createDbCatalog;
  const app = new Hono<{ Bindings: Env }>();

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
      allowHeaders: ["Content-Type", "Accept", "Mcp-Session-Id", "Mcp-Protocol-Version"],
      exposeHeaders: ["Mcp-Session-Id"],
      maxAge: 86400,
    }),
  );

  app.get("/", (c) => {
    const site = siteConfig(c.env);
    const endpoint = publicEndpoint(c.req.url);
    return c.json(
      {
        name: "Kesai MCP",
        version: SERVER_VERSION,
        description:
          "Remote MCP server for Kesai: search, compare and fetch measured open-source UI components (size, primitives, licence, install command, source with credit).",
        endpoint: MCP_PATH,
        url: endpoint,
        transport: "streamable-http (stateless, JSON responses)",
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

  const serverCard = (c: { env: Env; req: { url: string } }) => {
    const site = siteConfig(c.env);
    const endpoint = publicEndpoint(c.req.url);
    return {
      $schema: "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
      name: "dev.kesai/mcp",
      title: "Kesai MCP",
      version: SERVER_VERSION,
      description:
        "Search, compare, and fetch measured open-source UI components (gzip size, headless primitives, licence, install command, and credited source).",
      websiteUrl: site.siteUrl,
      repository: {
        url: "https://github.com/saisharan221/component-library",
        source: "github",
      },
      remotes: [{ type: "streamable-http", url: endpoint }],
      authentication: { required: false },
      capabilities: { tools: true, resources: true, prompts: true },
      tools: TOOL_NAMES,
      resources: RESOURCE_URIS,
      prompts: PROMPT_NAMES,
    };
  };

  app.get("/server.json", (c) =>
    c.json(serverCard(c), 200, { "cache-control": "public, max-age=300" }),
  );
  app.get("/.well-known/mcp/server-card.json", (c) =>
    c.json(serverCard(c), 200, { "cache-control": "public, max-age=300" }),
  );

  app.get("/health", (c) =>
    c.json(
      { ok: true, service: "kesai-mcp", dbConfigured: connectionString(c.env) !== null },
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
    // Check IP rate limit BEFORE reading or buffering any request body.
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
        site: siteConfig(c.env),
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
