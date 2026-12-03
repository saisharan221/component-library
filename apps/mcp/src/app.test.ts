// End-to-end tests of the Worker app: real Hono routing + real MCP Streamable HTTP transport over
// `app.request()`, with a deterministic in-memory catalog and a fake preview-origin fetch.
import { describe, expect, test } from "bun:test";
import { createApp } from "./app.ts";
import type { Env } from "./env.ts";
import { PROMPT_NAMES, TOOL_NAMES } from "./server.ts";
import { fakeFetch, fixtureCatalog, TEST_ENV } from "./testing.ts";

const ACCEPT = "application/json, text/event-stream";

function setup(env: Env = TEST_ENV) {
  const source = fakeFetch();
  const app = createApp({ catalog: () => fixtureCatalog(), fetch: source.fetch });
  let nextId = 1;
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    app.request(
      "/mcp",
      {
        method: "POST",
        headers: { "content-type": "application/json", accept: ACCEPT, ...headers },
        body: JSON.stringify(body),
      },
      env,
    );
  // biome-ignore lint/suspicious/noExplicitAny: JSON-RPC payloads are untyped in tests.
  const rpc = async (method: string, params?: unknown): Promise<any> => {
    const res = await post({ jsonrpc: "2.0", id: nextId++, method, params });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    return res.json();
  };
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const body = await rpc("tools/call", { name, arguments: args });
    expect(body.error).toBeUndefined();
    return body.result as {
      isError?: boolean;
      content: { type: string; text: string }[];
      // biome-ignore lint/suspicious/noExplicitAny: structured tool output.
      structuredContent?: any;
    };
  };
  return { app, post, rpc, call, source, env };
}

describe("HTTP surface", () => {
  test("GET / returns discovery info", async () => {
    const { app } = setup();
    const res = await app.request("https://mcp.kesai.dev/", {}, TEST_ENV);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.name).toBe("Kesai MCP");
    expect(body.endpoint).toBe("/mcp");
    expect(body.siteUrl).toBe("https://kesai.test");
    expect(body.tools).toEqual([...TOOL_NAMES]);
    expect(body.setup.claudeCode).toBe(
      "claude mcp add --transport http kesai https://mcp.kesai.dev/mcp",
    );
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
  });

  test("setup URL is forced to https except on localhost", async () => {
    const { app } = setup();
    const remote = await (await app.request("http://mcp.kesai.dev/", {}, TEST_ENV)).json();
    expect(remote.setup.claudeCode).toEndWith("https://mcp.kesai.dev/mcp");
    const local = await (await app.request("http://localhost:3001/", {}, TEST_ENV)).json();
    expect(local.setup.claudeCode).toEndWith("http://localhost:3001/mcp");
  });

  test("GET /server.json and /.well-known/mcp/server-card.json return registry metadata", async () => {
    const { app } = setup();
    for (const path of ["/server.json", "/.well-known/mcp/server-card.json"]) {
      const res = await app.request(`https://mcp.kesai.dev${path}`, {}, TEST_ENV);
      expect(res.status).toBe(200);
      expect(res.headers.get("access-control-allow-origin")).toBe("*");
      const body = await res.json();
      expect(body.name).toBe("dev.kesai/mcp");
      expect(body.description.length).toBeLessThanOrEqual(100);
      expect(body.repository.subfolder).toBe("apps/mcp");
      expect(body.authentication).toEqual({ required: false });
      expect(body.remotes).toEqual([{ type: "streamable-http", url: "https://mcp.kesai.dev/mcp" }]);
      expect(body.tools).toEqual([...TOOL_NAMES]);
    }
  });

  test("GET /health reports DB configuration without caching", async () => {
    const { app } = setup();
    const bare = await app.request("/health", {}, TEST_ENV);
    expect(bare.headers.get("cache-control")).toBe("no-store");
    expect(bare.headers.get("x-content-type-options")).toBe("nosniff");
    expect(bare.headers.get("referrer-policy")).toBe("no-referrer");
    expect(bare.headers.get("x-frame-options")).toBe("DENY");
    expect(bare.headers.get("strict-transport-security")).toBeNull();
    expect(await bare.json()).toEqual({
      ok: true,
      service: "kesai-mcp",
      dbConfigured: false,
      authRequired: false,
    });

    const prod = await app.request("https://mcp.kesai.dev/health", {}, TEST_ENV);
    expect(prod.headers.get("strict-transport-security")).toBe(
      "max-age=31536000; includeSubDomains",
    );

    const withUrl = await app.request("/health", {}, { ...TEST_ENV, DATABASE_URL: "postgres://x" });
    expect((await withUrl.json()).dbConfigured).toBe(true);
    const withHyperdrive = await app.request(
      "/health",
      {},
      { ...TEST_ENV, HYPERDRIVE: { connectionString: "postgres://hd" } },
    );
    expect((await withHyperdrive.json()).dbConfigured).toBe(true);
  });

  test("OPTIONS /mcp answers CORS preflight for allowed origins", async () => {
    const { app } = setup();
    const res = await app.request(
      "https://mcp.kesai.test/mcp",
      {
        method: "OPTIONS",
        headers: {
          origin: "https://kesai.test",
          "access-control-request-method": "POST",
          "access-control-request-headers": "content-type, mcp-protocol-version",
        },
      },
      TEST_ENV,
    );
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("https://kesai.test");
    expect(res.headers.get("vary")).toContain("Origin");
    expect(res.headers.get("access-control-allow-methods")).toBe("POST,OPTIONS");
    expect(res.headers.get("access-control-allow-headers")).toBe(
      "Authorization,Content-Type,Accept,Mcp-Session-Id,Mcp-Protocol-Version",
    );
    expect(res.headers.get("access-control-expose-headers")).toBe(
      "Mcp-Session-Id,WWW-Authenticate",
    );
  });

  test("disallowed Origin headers are rejected with 403 on preflight and POST", async () => {
    const { app } = setup();
    for (const origin of [
      "https://evil.example",
      "null",
      "https://kesai.test.evil.example",
      "http://localhost:3000",
    ]) {
      const preflight = await app.request(
        "https://mcp.kesai.test/mcp",
        {
          method: "OPTIONS",
          headers: {
            origin,
            "access-control-request-method": "POST",
          },
        },
        TEST_ENV,
      );
      expect(preflight.status).toBe(403);
      expect(preflight.headers.get("access-control-allow-origin")).toBeNull();

      const postRes = await app.request(
        "https://mcp.kesai.test/mcp",
        {
          method: "POST",
          headers: {
            origin,
            "content-type": "application/json",
            accept: ACCEPT,
          },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
        },
        TEST_ENV,
      );
      expect(postRes.status).toBe(403);
      expect(postRes.headers.get("access-control-allow-origin")).toBeNull();
    }
  });

  test("configured ALLOWED_ORIGINS and loopback-on-loopback are allowed, native clients omit Origin", async () => {
    const { app } = setup();
    const envWithExtra: Env = {
      ...TEST_ENV,
      ALLOWED_ORIGINS: "https://www.kesai.test, https://inspector.example",
    };
    const configured = await app.request(
      "https://mcp.kesai.test/mcp",
      {
        method: "POST",
        headers: {
          origin: "https://inspector.example",
          "content-type": "application/json",
          accept: ACCEPT,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      },
      envWithExtra,
    );
    expect(configured.status).toBe(200);
    expect(configured.headers.get("access-control-allow-origin")).toBe("https://inspector.example");

    const local = await app.request(
      "http://localhost:3001/mcp",
      {
        method: "POST",
        headers: {
          origin: "http://localhost:6274",
          "content-type": "application/json",
          accept: ACCEPT,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      },
      TEST_ENV,
    );
    expect(local.status).toBe(200);
    expect(local.headers.get("access-control-allow-origin")).toBe("http://localhost:6274");

    const native = await app.request(
      "https://mcp.kesai.test/mcp",
      {
        method: "POST",
        headers: { "content-type": "application/json", accept: ACCEPT },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      },
      TEST_ENV,
    );
    expect(native.status).toBe(200);
    expect(native.headers.get("access-control-allow-origin")).toBeNull();
  });

  test("GET and DELETE /mcp are 405 on this stateless server", async () => {
    const { app } = setup();
    for (const method of ["GET", "DELETE", "PUT"]) {
      const res = await app.request("/mcp", { method, headers: { accept: ACCEPT } }, TEST_ENV);
      expect(res.status).toBe(405);
      expect(res.headers.get("allow")).toBe("POST, OPTIONS");
      expect((await res.json()).error.code).toBe(-32000);
    }
  });

  test("unknown paths 404 as JSON", async () => {
    const { app } = setup();
    const res = await app.request("/nope", {}, TEST_ENV);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found", endpoint: "/mcp" });
  });

  test("rate limiter binding returns 429 with Retry-After before reading the body", async () => {
    const keys: string[] = [];
    const env: Env = {
      ...TEST_ENV,
      MCP_RATE_LIMITER: {
        limit: async ({ key }) => {
          keys.push(key);
          return { success: false };
        },
      },
    };
    const { app, post } = setup(env);
    const res = await post(
      { jsonrpc: "2.0", id: 1, method: "tools/list" },
      { "cf-connecting-ip": "203.0.113.7", origin: "https://kesai.test" },
    );
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
    expect(res.headers.get("access-control-allow-origin")).toBe("https://kesai.test");
    expect(keys).toEqual(["203.0.113.7"]);

    // Oversized / streaming body must be rejected with 429 before bodyLimit or stream read runs.
    let pulled = false;
    const stream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          pulled = true;
          controller.enqueue(new TextEncoder().encode("x".repeat(300_000)));
          controller.close();
        },
      },
      { highWaterMark: 0 },
    );
    const req = new Request("https://mcp.kesai.test/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: ACCEPT,
        "cf-connecting-ip": "203.0.113.8",
      },
      body: stream,
    });
    const streamed = await app.request(req, undefined, env);
    expect(streamed.status).toBe(429);
    expect(req.bodyUsed).toBe(false);
    expect(pulled).toBe(false);
  });

  test("rate limiter lets allowed requests through", async () => {
    const env: Env = { ...TEST_ENV, MCP_RATE_LIMITER: { limit: async () => ({ success: true }) } };
    const { rpc } = setup(env);
    const body = await rpc("tools/list");
    expect(body.result.tools).toHaveLength(TOOL_NAMES.length);
  });

  test("oversized bodies are rejected with 413", async () => {
    const { app } = setup();
    const res = await app.request(
      "/mcp",
      {
        method: "POST",
        headers: { "content-type": "application/json", accept: ACCEPT },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping", pad: "x".repeat(300_000) }),
      },
      TEST_ENV,
    );
    expect(res.status).toBe(413);
  });

  test("JSON-RPC batch arrays are rejected with 400", async () => {
    const { post } = setup();
    const res = await post([
      { jsonrpc: "2.0", id: 1, method: "tools/list" },
      { jsonrpc: "2.0", id: 2, method: "tools/list" },
    ]);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe(-32600);
    expect(body.error.message).toContain("batch");
  });

  test("malformed JSON is a JSON-RPC parse error", async () => {
    const { app } = setup();
    const res = await app.request(
      "/mcp",
      {
        method: "POST",
        headers: { "content-type": "application/json", accept: ACCEPT },
        body: "{not json",
      },
      TEST_ENV,
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe(-32700);
  });
});

describe("MCP protocol over Streamable HTTP", () => {
  test("initialize advertises tools, resources, prompts and instructions", async () => {
    const { post } = setup();
    const res = await post({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "test", version: "1.0.0" },
      },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("mcp-session-id")).toBeNull();
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    const body = await res.json();
    expect(body.result.serverInfo).toMatchObject({ name: "kesai", title: "Kesai MCP" });
    expect(body.result.protocolVersion).toBe("2025-06-18");
    expect(Object.keys(body.result.capabilities)).toEqual(
      expect.arrayContaining(["tools", "resources", "prompts"]),
    );
    expect(body.result.instructions).toContain("compare_components");
  });

  test("notifications are accepted with 202", async () => {
    const { post } = setup();
    const res = await post({ jsonrpc: "2.0", method: "notifications/initialized" });
    expect(res.status).toBe(202);
  });

  test("tools/list exposes every read-only tool with capped limits", async () => {
    const { rpc } = setup();
    const { result } = await rpc("tools/list");
    // biome-ignore lint/suspicious/noExplicitAny: JSON schema shapes.
    const tools = result.tools as any[];
    expect(tools.map((t) => t.name).sort()).toEqual([...TOOL_NAMES].sort());
    for (const tool of tools) {
      expect(tool.annotations.readOnlyHint).toBe(true);
      expect(tool.description.length).toBeGreaterThan(20);
    }
    const byName = Object.fromEntries(tools.map((t) => [t.name, t.inputSchema]));
    expect(byName.search_components.properties.limit).toMatchObject({ maximum: 25, default: 10 });
    expect(byName.search_components.properties.query).toMatchObject({
      minLength: 1,
      maxLength: 120,
    });
    expect(byName.search_components.required).toEqual(["query"]);
    expect(byName.search_components.properties.adapter.enum).toEqual([
      "registry",
      "npm",
      "html",
      "source",
      "index-only",
    ]);
    expect(byName.compare_components.properties.limit).toMatchObject({ maximum: 25, default: 12 });
    expect(byName.list_libraries.properties.limit).toMatchObject({ maximum: 50, default: 20 });
    expect(byName.get_library.properties.limit).toMatchObject({ maximum: 50, default: 25 });
    expect(byName.get_component_source.properties.includeCredit.default).toBe(true);
  });

  test("resources/list and resources/templates/list", async () => {
    const { rpc } = setup();
    const list = await rpc("resources/list");
    const uris = list.result.resources.map((r: { uri: string }) => r.uri);
    expect(uris).toContain("kesai://types");
    expect(uris).toContain("kesai://compare/dialog");
    const templates = await rpc("resources/templates/list");
    expect(
      templates.result.resourceTemplates.map((t: { uriTemplate: string }) => t.uriTemplate).sort(),
    ).toEqual([
      "kesai://compare/{type}",
      "kesai://component/{lib}/{item}",
      "kesai://references/{pattern}",
    ]);
  });

  test("prompts/list and prompts/get pick_component", async () => {
    const { rpc } = setup();
    const list = await rpc("prompts/list");
    expect(list.result.prompts.map((p: { name: string }) => p.name)).toEqual([...PROMPT_NAMES]);
    const got = await rpc("prompts/get", {
      name: "pick_component",
      arguments: { componentType: "Date Picker", maxSizeKb: "20", primitive: "Radix" },
    });
    const text = got.result.messages[0].content.text as string;
    expect(text).toContain('`compare_components` with `{ "type": "date-picker" }`');
    expect(text).toContain("gzip size ≤ 20 KB");
    expect(text).toContain("built on Radix");
    expect(text).toContain("top 2");
    expect(text).toContain("get_component_source");
  });

  test("unknown tools are a tool error, unknown methods a JSON-RPC error", async () => {
    const { rpc } = setup();
    const tool = await rpc("tools/call", { name: "drop_tables", arguments: {} });
    expect(tool.result?.isError ?? Boolean(tool.error)).toBe(true);
    const method = await rpc("sampling/whatever");
    expect(method.error.code).toBe(-32601);
  });
});

describe("tools", () => {
  test("search_components ranks matches and returns measured facts + libraries", async () => {
    const { call } = setup();
    const result = await call("search_components", { query: "dialog" });
    expect(result.isError).toBeUndefined();
    const data = result.structuredContent;
    expect(data.components.map((c: { id: string }) => c.id)).toEqual([
      "shadcn/dialog",
      "heroui/dialog",
      "legacy-kit/modal",
      "mui/dialog",
    ]);
    expect(data.components[0]).toEqual({
      id: "shadcn/dialog",
      title: "Dialog",
      library: "shadcn/ui",
      librarySlug: "shadcn",
      stars: 90000,
      componentType: "dialog",
      isDemo: false,
      adapter: "registry",
      licence: "MIT",
      licenceClass: "osi",
      sizeKB: 4.2,
      sizeTotalKB: null,
      primitives: ["Radix UI"],
      engines: [],
      packages: ["radix-ui"],
      filesAdded: 1,
      installCmd: "npx shadcn@latest add dialog",
      previewUrl: "https://previews.test/shadcn/dialog/index.html",
      kesaiUrl: "https://kesai.test/c/shadcn/dialog",
    });
    expect(result.content[0]?.text).toContain('Found 4 components for "dialog"');
    expect(JSON.parse(result.content[1]?.text ?? "{}")).toEqual(data);
  });

  test("search_components filters by primitive (case-insensitive), size, adapter, licence", async () => {
    const { call } = setup();
    const radix = await call("search_components", { query: "dialog", primitive: "RADIX" });
    expect(radix.structuredContent.components.map((c: { id: string }) => c.id)).toEqual([
      "shadcn/dialog",
    ]);
    const small = await call("search_components", { query: "dialog", maxSizeKb: 2 });
    expect(small.structuredContent.components.map((c: { id: string }) => c.id).sort()).toEqual([
      "legacy-kit/modal",
      "mui/dialog",
    ]);
    const html = await call("search_components", { query: "modal", adapter: "html" });
    expect(html.structuredContent.components.map((c: { id: string }) => c.id)).toEqual([
      "legacy-kit/modal",
    ]);
    const notStated = await call("search_components", {
      query: "dialog",
      licenceClass: "not-stated",
    });
    expect(notStated.structuredContent.components).toHaveLength(1);
    const limited = await call("search_components", { query: "dialog", limit: 1 });
    expect(limited.structuredContent.components).toHaveLength(1);
  });

  test("search_components encodes kesaiUrl path segments", async () => {
    const { call } = setup();
    const result = await call("search_components", { query: "menu" });
    expect(result.structuredContent.components[0].kesaiUrl).toBe(
      "https://kesai.test/c/acme/menu%20%26%20more",
    );
  });

  test("search_components treats LIKE wildcards literally", async () => {
    const { call } = setup();
    const pct = await call("search_components", { query: "%" });
    // Only the library literally named "Acme 100%_UI" contains a `%`.
    expect(pct.structuredContent.components.map((c: { id: string }) => c.id)).toEqual([
      "acme/menu & more",
    ]);
    const underscore = await call("search_components", { query: "_" });
    expect(underscore.structuredContent.components).toHaveLength(1);
    const libs = await call("search_components", { query: "100%_UI" });
    expect(libs.structuredContent.libraries.map((l: { slug: string }) => l.slug)).toEqual(["acme"]);
  });

  test("compare_components prefers curated compare-set order with summary stats", async () => {
    const { call } = setup();
    const result = await call("compare_components", { type: "dialog" });
    const data = result.structuredContent;
    expect(data.ordering).toBe("compare_set");
    expect(data.kesaiUrl).toBe("https://kesai.test/compare/dialog");
    expect(data.components.map((c: { id: string }) => c.id)).toEqual([
      "mui/dialog",
      "shadcn/dialog",
      "heroui/dialog",
    ]);
    expect(data.components[1]).toMatchObject({
      library: "shadcn/ui",
      stars: 90000,
      licence: "MIT",
      adapter: "registry",
      primitives: ["Radix UI"],
      engines: [],
      packages: ["radix-ui"],
      filesAdded: 1,
      sizeKB: 4.2,
      installCmd: "npx shadcn@latest add dialog",
      previewUrl: "https://previews.test/shadcn/dialog/index.html",
      kesaiUrl: "https://kesai.test/c/shadcn/dialog",
    });
    expect(data.summary).toEqual({
      count: 3,
      libraries: 3,
      lightest: { id: "mui/dialog", library: "MUI", sizeKB: 2 },
      mostCommonPrimitive: { name: "Radix UI", count: 1 },
    });
    expect(result.content[0]?.text).toContain("| Library | Size |");
  });

  test("compare_components normalises the type and falls back to previews of that type", async () => {
    const { call } = setup();
    const result = await call("compare_components", { type: "Date Picker" });
    expect(result.structuredContent.type).toBe("date-picker");
    expect(result.structuredContent.ordering).toBe("type");
    expect(result.structuredContent.components.map((c: { id: string }) => c.id)).toEqual([
      "mui/date-picker",
    ]);
    expect(result.structuredContent.summary.lightest).toBeNull();
  });

  test("compare_components with adapter filter and limit", async () => {
    const { call } = setup();
    const npm = await call("compare_components", { type: "dialog", adapter: "npm", limit: 1 });
    expect(npm.structuredContent.components.map((c: { id: string }) => c.id)).toEqual([
      "mui/dialog",
    ]);
    const html = await call("compare_components", { type: "dialog", adapter: "html" });
    // Nothing in the curated set is html → fall back to all html dialogs.
    expect(html.structuredContent.ordering).toBe("type");
    expect(html.structuredContent.components.map((c: { id: string }) => c.id)).toEqual([
      "legacy-kit/modal",
    ]);
  });

  test("compare_components reports unknown types as a tool error", async () => {
    const { call } = setup();
    const result = await call("compare_components", { type: "hoverboard" });
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("kesai://types");
  });

  test("get_component_source bundles files under a credit header", async () => {
    const { call, source } = setup();
    const result = await call("get_component_source", { id: "shadcn/dialog" });
    expect(result.isError).toBeUndefined();
    const data = result.structuredContent;
    expect(data).toMatchObject({
      id: "shadcn/dialog",
      installCmd: "npx shadcn@latest add dialog",
      kesaiUrl: "https://kesai.test/c/shadcn/dialog",
      compareUrl: "https://kesai.test/compare/dialog",
      libraryUrl: "https://kesai.test/libraries/shadcn",
      facts: { primitives: ["Radix UI"] },
    });
    expect(data.source.filePaths).toEqual(["components/ui/dialog.tsx", "lib/utils.ts"]);
    expect(data.source.files).toBeUndefined();
    expect(data.source.creditIncluded).toBe(true);
    expect(data.source.bundled).toContain("Dialog from shadcn/ui by shadcn/ui team");
    expect(data.source.bundled).toContain("Licence: MIT");
    expect(data.source.bundled).toContain("Found via Kesai. Keep this notice");
    expect(data.source.bundled).toContain("// components/ui/dialog.tsx");
    const text = result.content[0]?.text ?? "";
    expect(text).toContain("```tsx");
    expect(text).toContain("Found via Kesai");
    expect(source.calls).toEqual(["https://previews.test/shadcn/src/dialog.json"]);

    const filesOnly = await call("get_component_source", { id: "shadcn/dialog", format: "files" });
    expect(filesOnly.structuredContent.source.files).toHaveLength(2);
    expect(filesOnly.structuredContent.source.bundled).toBeNull();

    const both = await call("get_component_source", { id: "shadcn/dialog", format: "both" });
    expect(both.structuredContent.source.files).toHaveLength(2);
    expect(both.structuredContent.source.bundled).toContain("Found via Kesai");
  });

  test("get_component_source without credit and html credit style", async () => {
    const { call } = setup();
    const bare = await call("get_component_source", { id: "shadcn/button", includeCredit: false });
    expect(bare.structuredContent.source.bundled).toBeNull();
    expect(bare.content[0]?.text).not.toContain("Found via Kesai");
    expect(bare.content[0]?.text).toContain("export function Button()");

    const html = await call("get_component_source", { id: "legacy-kit/modal" });
    expect(html.structuredContent.source.bundled).toStartWith("<!--");
    expect(html.content[0]?.text).toContain("```html");
  });

  test("get_component_source refuses source URLs off PREVIEW_ORIGIN", async () => {
    const { call, source } = setup();
    for (const id of ["heroui/dialog"]) {
      const result = await call("get_component_source", { id });
      expect(result.isError).toBeUndefined();
      expect(result.structuredContent.source).toBeNull();
      expect(result.structuredContent.sourceNote).toContain("not on the Kesai preview origin");
      expect(result.structuredContent.installCmd).toBe("npm i @heroui/react");
    }
    expect(source.calls).toEqual([]);
  });

  test("get_component_source still returns metadata when the bundle is missing", async () => {
    const { call } = setup();
    const missing = await call("get_component_source", { id: "mui/dialog" });
    expect(missing.structuredContent.source).toBeNull();
    expect(missing.structuredContent.sourceNote).toContain("HTTP 404");
    expect(missing.content[0]?.text).toContain("Use the install command instead");
    const none = await call("get_component_source", { id: "mui/date-picker" });
    expect(none.structuredContent.sourceNote).toContain("No source bundle");
  });

  test("get_component_source validates ids and reports unknown components", async () => {
    const { call } = setup();
    for (const id of ["nope", "a/", "/b", "a b/c", "x".repeat(201)]) {
      const result = await call("get_component_source", { id });
      expect(result.isError).toBe(true);
    }
    const dotdot = await call("get_component_source", { id: "shadcn/../secret" });
    expect(dotdot.isError).toBe(true);
    const unknown = await call("get_component_source", { id: "shadcn/hoverboard" });
    expect(unknown.isError).toBe(true);
    expect(unknown.content[0]?.text).toContain("not found");
  });

  test("list_libraries filters and returns library facts", async () => {
    const { call } = setup();
    const all = await call("list_libraries");
    expect(all.structuredContent.libraries[0]).toEqual({
      slug: "shadcn",
      name: "shadcn/ui",
      adapter: "registry",
      framework: "react",
      licence: "MIT",
      licenceClass: "osi",
      stars: 90000,
      itemCount: 60,
      previewCount: 2,
      hasMeasuredPreviews: true,
      featured: true,
      homepage: "https://shadcn.example",
      kesaiUrl: "https://kesai.test/libraries/shadcn",
    });
    const measured = await call("list_libraries", { hasPreviews: true });
    expect(
      measured.structuredContent.libraries.every(
        (l: { previewCount: number; hasMeasuredPreviews: boolean }) =>
          l.previewCount > 0 && l.hasMeasuredPreviews,
      ),
    ).toBe(true);
    const featured = await call("list_libraries", { featuredOnly: true });
    expect(featured.structuredContent.libraries).toHaveLength(1);
    const vue = await call("list_libraries", { framework: "VUE" });
    expect(vue.structuredContent.libraries.map((l: { slug: string }) => l.slug)).toEqual(["acme"]);
    const html = await call("list_libraries", { adapter: "html", licenceClass: "not-stated" });
    expect(html.structuredContent.libraries.map((l: { slug: string }) => l.slug)).toEqual([
      "legacy-kit",
    ]);
    const q = await call("list_libraries", { query: "hero", limit: 1 });
    expect(q.structuredContent.libraries.map((l: { slug: string }) => l.slug)).toEqual(["heroui"]);
  });

  test("get_library returns metadata and its previews", async () => {
    const { call } = setup();
    const result = await call("get_library", { slug: "shadcn" });
    const data = result.structuredContent;
    expect(data.library).toMatchObject({
      slug: "shadcn",
      previewCount: 2,
      author: "shadcn/ui team",
    });
    expect(data.previews).toEqual([
      {
        id: "shadcn/button",
        title: "Button",
        componentType: "button",
        sizeKB: 1,
        installCmd: "npx shadcn@latest add button",
        previewUrl: "https://previews.test/shadcn/button/index.html",
        kesaiUrl: "https://kesai.test/c/shadcn/button",
      },
      expect.objectContaining({ id: "shadcn/dialog" }),
    ]);
    const typed = await call("get_library", { slug: "shadcn", type: "dialog", limit: 5 });
    expect(typed.structuredContent.previews.map((p: { id: string }) => p.id)).toEqual([
      "shadcn/dialog",
    ]);
    const missing = await call("get_library", { slug: "nope" });
    expect(missing.isError).toBe(true);
  });

  test("get_shortlist returns public shortlists in order", async () => {
    const { call } = setup();
    const result = await call("get_shortlist", { slug: "team-picks" });
    const data = result.structuredContent;
    expect(data.title).toBe("Team picks");
    expect(data.url).toBe("https://kesai.test/shortlist?list=team-picks");
    expect(
      data.components.map((c: { id: string; position: number }) => [c.position, c.id]),
    ).toEqual([
      [1, "shadcn/button"],
      [2, "mui/dialog"],
    ]);
    expect(data.components[0]).toMatchObject({
      installCmd: "npx shadcn@latest add button",
      licence: "MIT",
      previewUrl: "https://previews.test/shadcn/button/index.html",
      kesaiUrl: "https://kesai.test/c/shadcn/button",
    });
  });

  test("get_shortlist refuses private and missing shortlists", async () => {
    const { call } = setup();
    for (const slug of ["secret", "missing"]) {
      const result = await call("get_shortlist", { slug });
      expect(result.isError).toBe(true);
      expect(result.content[0]?.text).toBe(`Shortlist \`${slug}\` not found or not public.`);
      expect(JSON.stringify(result)).not.toContain("heroui");
    }
  });

  test("invalid inputs are rejected by the Zod schemas", async () => {
    const { call } = setup();
    const cases: [string, Record<string, unknown>][] = [
      ["search_components", {}],
      ["search_components", { query: "" }],
      ["search_components", { query: "x".repeat(121) }],
      ["search_components", { query: "x", limit: 26 }],
      ["search_components", { query: "x", limit: 0 }],
      ["search_components", { query: "x", limit: 2.5 }],
      ["search_components", { query: "x", adapter: "cdn" }],
      ["search_components", { query: "x", licenceClass: "gpl" }],
      ["search_components", { query: "x", maxSizeKb: -1 }],
      ["compare_components", {}],
      ["compare_components", { type: "dialog", limit: 100 }],
      ["get_component_source", { id: 42 }],
      ["get_component_source", { id: "a/b", includeCredit: "yes" }],
      ["list_libraries", { limit: 51 }],
      ["get_library", { slug: "../etc" }],
      ["get_shortlist", { slug: "" }],
      ["get_shortlist", { slug: "a/b" }],
    ];
    for (const [name, args] of cases) {
      const result = await call(name, args);
      expect({ name, args, isError: result.isError }).toEqual({ name, args, isError: true });
    }
  });

  test("blank and separator-only queries are refused before querying the catalog", async () => {
    const { call } = setup();
    for (const query of ["   ", ",,,", " , , "]) {
      const result = await call("search_components", { query });
      expect(result.isError).toBe(true);
    }
  });
});

describe("resources", () => {
  test("kesai://types lists types with counts and compare availability", async () => {
    const { rpc } = setup();
    const res = await rpc("resources/read", { uri: "kesai://types" });
    const content = res.result.contents[0];
    expect(content.mimeType).toBe("application/json");
    const data = JSON.parse(content.text);
    expect(data.dbConfigured).toBe(true);
    expect(data.types[0]).toEqual({
      type: "dialog",
      label: "Dialog",
      previewCount: 4,
      libraryCount: 4,
      hasCompareSet: true,
      compareResource: "kesai://compare/dialog",
      kesaiUrl: "https://kesai.test/compare/dialog",
    });
    expect(data.types.map((t: { type: string }) => t.type)).toContain("date-picker");
  });

  test("kesai://compare/{type} returns the comparison JSON", async () => {
    const { rpc } = setup();
    const res = await rpc("resources/read", { uri: "kesai://compare/dialog" });
    const data = JSON.parse(res.result.contents[0].text);
    expect(data.type).toBe("dialog");
    expect(data.components).toHaveLength(3);
    expect(data.summary.lightest.id).toBe("mui/dialog");
  });

  test("kesai://component/{lib}/{item} returns metadata and links", async () => {
    const { rpc } = setup();
    const res = await rpc("resources/read", { uri: "kesai://component/shadcn/button" });
    const data = JSON.parse(res.result.contents[0].text);
    expect(data).toMatchObject({
      id: "shadcn/button",
      installCmd: "npx shadcn@latest add button",
      kesaiUrl: "https://kesai.test/c/shadcn/button",
      compareUrl: "https://kesai.test/compare/button",
      facts: { primitives: ["Radix UI"] },
    });
  });

  test("unknown resources are a JSON-RPC error", async () => {
    const { rpc } = setup();
    for (const uri of [
      "kesai://compare/hoverboard",
      "kesai://component/shadcn/nope",
      "kesai://x",
    ]) {
      const res = await rpc("resources/read", { uri });
      expect(res.error).toBeDefined();
      expect(res.result).toBeUndefined();
    }
  });
});

describe("DB not configured", () => {
  // The default app uses the Postgres catalog, which degrades to empty without a connection.
  const app = createApp();
  const env: Env = TEST_ENV;
  // biome-ignore lint/suspicious/noExplicitAny: JSON-RPC payloads are untyped in tests.
  const rpc = async (method: string, params?: unknown): Promise<any> => {
    const res = await app.request(
      "/mcp",
      {
        method: "POST",
        headers: { "content-type": "application/json", accept: ACCEPT },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      },
      env,
    );
    expect(res.status).toBe(200);
    return res.json();
  };

  test("tools return empty results with a dbConfigured: false hint", async () => {
    const calls: [string, Record<string, unknown>][] = [
      ["search_components", { query: "dialog" }],
      ["compare_components", { type: "dialog" }],
      ["get_component_source", { id: "shadcn/button" }],
      ["list_libraries", {}],
      ["get_library", { slug: "shadcn" }],
      ["get_shortlist", { slug: "team-picks" }],
    ];
    for (const [name, args] of calls) {
      const body = await rpc("tools/call", { name, arguments: args });
      expect(body.result.isError).toBeUndefined();
      expect(body.result.structuredContent.dbConfigured).toBe(false);
      expect(body.result.content[0].text).toContain("dbConfigured: false");
    }
  });

  test("kesai://types reports dbConfigured: false", async () => {
    const body = await rpc("resources/read", { uri: "kesai://types" });
    expect(JSON.parse(body.result.contents[0].text)).toEqual({ dbConfigured: false, types: [] });
  });
});
