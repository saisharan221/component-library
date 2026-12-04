import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { handleAgentDiscovery } from "./agent-discovery.ts";
import { registerWebMcpTools, type WebMcpToolDefinition } from "./webmcp.ts";

const SITE = {
  siteName: "Kesai",
  siteTagline: "Every open-source UI component, rendered live and compared side by side.",
  siteUrl: "https://kesai.dev",
  mcpUrl: "https://mcp.kesai.dev/mcp",
  clerkIssuer: "https://clerk.kesai.dev",
};

describe("agent-discovery endpoints", () => {
  it("serves RFC 9727 API catalog with application/linkset+json and CORS", async () => {
    const req = new Request("https://kesai.dev/.well-known/api-catalog", {
      headers: { Accept: "application/linkset+json, application/json" },
    });
    const res = await handleAgentDiscovery(req, "/.well-known/api-catalog", { site: SITE });
    expect(res?.status).toBe(200);
    expect(res?.headers.get("content-type")).toContain("application/linkset+json");
    expect(res?.headers.get("access-control-allow-origin")).toBe("*");
    const body = (await res?.json()) as { linkset: Array<Record<string, unknown>> };
    expect(body.linkset.length).toBeGreaterThanOrEqual(2);
    expect(body.linkset[0]?.anchor).toBe("https://kesai.dev/api");
    expect(body.linkset[0]?.["service-desc"]).toBeDefined();
    expect(body.linkset[0]?.["service-doc"]).toBeDefined();
    expect(body.linkset[0]?.status).toBeDefined();
  });

  it("serves OpenAPI 3.1 spec at /openapi.json", async () => {
    const req = new Request("https://kesai.dev/openapi.json");
    const res = await handleAgentDiscovery(req, "/openapi.json", { site: SITE });
    expect(res?.status).toBe(200);
    expect(res?.headers.get("content-type")).toContain("application/openapi+json");
    const spec = (await res?.json()) as { openapi: string; paths: Record<string, unknown> };
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.paths["/api/search"]).toBeDefined();
    expect(spec.paths["/api/health"]).toBeDefined();
    expect(spec.paths["/.well-known/search"]).toBeDefined();
  });

  it("serves SEP-1649 MCP Server Card at /.well-known/mcp/server-card.json", async () => {
    const req = new Request("https://kesai.dev/.well-known/mcp/server-card.json");
    const res = await handleAgentDiscovery(req, "/.well-known/mcp/server-card.json", {
      site: SITE,
    });
    expect(res?.status).toBe(200);
    const card = (await res?.json()) as {
      serverInfo: { name: string; version: string };
      transport: { type: string; endpoint: string };
      capabilities: { tools: unknown; resources: unknown; prompts: unknown };
      tools: Array<{ name: string }>;
    };
    expect(card.serverInfo.name).toBe("kesai");
    expect(card.serverInfo.version).toBeTruthy();
    expect(card.transport.endpoint).toBe("https://mcp.kesai.dev/mcp");
    expect(card.capabilities.tools).toBeTruthy();
    expect(card.capabilities.resources).toBeTruthy();
    expect(card.capabilities.prompts).toBeTruthy();
    expect(card.tools.map((t) => t.name)).toContain("get_site");
    expect(card.tools.map((t) => t.name)).toContain("find_components_like");
  });

  it("negotiates Markdown for /sites and /sites/<slug>", async () => {
    const res = await handleAgentDiscovery(
      new Request("https://kesai.dev/sites/grafana", { headers: { Accept: "text/markdown" } }),
      "/sites/grafana",
      { site: SITE },
    );
    expect(res?.status).toBe(200);
    expect(res?.headers.get("content-type")).toContain("text/markdown");
    const md = (await res?.text()) ?? "";
    expect(md).toContain("grafana");
    expect(md).toContain("get_site");
  });

  it("serves Agent Skills Discovery index v0.2.0 with exact matching SHA-256 digest", async () => {
    const indexRes = await handleAgentDiscovery(
      new Request("https://kesai.dev/.well-known/agent-skills/index.json"),
      "/.well-known/agent-skills/index.json",
      { site: SITE },
    );
    expect(indexRes?.status).toBe(200);
    const index = (await indexRes?.json()) as {
      $schema: string;
      skills: Array<{
        name: string;
        type: string;
        description: string;
        url: string;
        digest: string;
      }>;
    };
    expect(index.$schema).toBe("https://schemas.agentskills.io/discovery/0.2.0/schema.json");
    expect(index.skills.length).toBeGreaterThanOrEqual(1);
    const skill = index.skills[0];
    if (!skill) throw new Error("expected at least one skill");
    expect(skill.name).toBe("kesai-components");
    expect(skill.type).toBe("skill-md");
    expect(skill.url).toBe("https://kesai.dev/.well-known/agent-skills/kesai-components/SKILL.md");

    const mdRes = await handleAgentDiscovery(
      new Request(skill.url),
      "/.well-known/agent-skills/kesai-components/SKILL.md",
      { site: SITE },
    );
    expect(mdRes?.status).toBe(200);
    expect(mdRes?.headers.get("content-type")).toContain("text/markdown");
    const mdText = (await mdRes?.text()) ?? "";
    const expectedDigest = `sha256:${createHash("sha256").update(mdText, "utf8").digest("hex")}`;
    expect(skill.digest).toBe(expectedDigest);
  });

  it("serves ARD manifest at /.well-known/ai-catalog.json with CORS and valid entries", async () => {
    const req = new Request("https://kesai.dev/.well-known/ai-catalog.json", {
      headers: { Accept: "application/json" },
    });
    const res = await handleAgentDiscovery(req, "/.well-known/ai-catalog.json", { site: SITE });
    expect(res?.status).toBe(200);
    expect(res?.headers.get("content-type")).toContain("application/json");
    expect(res?.headers.get("access-control-allow-origin")).toBe("*");
    const ard = (await res?.json()) as {
      specVersion: string;
      host: { displayName: string; identifier: string };
      entries: Array<{
        identifier: string;
        displayName: string;
        type: string;
        url?: string;
        data?: unknown;
        representativeQueries: string[];
      }>;
    };
    expect(ard.specVersion).toBe("1.0");
    expect(ard.host.identifier).toBe("did:web:kesai.dev");
    expect(ard.entries.length).toBeGreaterThanOrEqual(1);
    for (const entry of ard.entries) {
      expect(entry.identifier).toMatch(/^urn:air:kesai\.dev:/);
      // Spec §3.4: exactly one of url or data.
      expect(Boolean(entry.url) !== Boolean(entry.data)).toBe(true);
      expect(entry.representativeQueries.length).toBeGreaterThanOrEqual(2);
      expect(entry.representativeQueries.length).toBeLessThanOrEqual(5);
    }
  });

  it("serves Markdown Search for Agents at /.well-known/search", async () => {
    const req = new Request("https://kesai.dev/.well-known/search?q=dialog", {
      headers: { Accept: "text/markdown" },
    });
    const res = await handleAgentDiscovery(req, "/.well-known/search", {
      site: SITE,
      search: async (q) => [
        {
          id: "compare:dialog",
          kind: "compare",
          title: `Dialog (${q})`,
          sub: "5 libraries compared live",
          url: "/compare/dialog",
        },
      ],
    });
    expect(res?.status).toBe(200);
    expect(res?.headers.get("content-type")).toContain("text/markdown");
    expect(res?.headers.get("accept-query")).toBe("q");
    expect(Number(res?.headers.get("x-markdown-tokens"))).toBeGreaterThan(0);
    const body = (await res?.text()) ?? "";
    expect(body.startsWith('# Search results for: "dialog"')).toBe(true);
    expect(body).toContain("https://kesai.dev/compare/dialog");
  });

  it("negotiates Markdown on Accept: text/markdown while leaving HTML default for browsers", async () => {
    const mdReq = new Request("https://kesai.dev/", {
      headers: { Accept: "text/markdown" },
    });
    const mdRes = await handleAgentDiscovery(mdReq, "/", { site: SITE });
    expect(mdRes?.status).toBe(200);
    expect(mdRes?.headers.get("content-type")).toContain("text/markdown");
    expect(Number(mdRes?.headers.get("x-markdown-tokens"))).toBeGreaterThan(10);
    expect(mdRes?.headers.get("vary")).toBe("Accept");
    expect(mdRes?.headers.get("link")).toContain('rel="api-catalog"');

    const browserReq = new Request("https://kesai.dev/", {
      headers: { Accept: "text/html,application/xhtml+xml,*/*;q=0.8" },
    });
    const browserRes = await handleAgentDiscovery(browserReq, "/", { site: SITE });
    expect(browserRes).toBeNull();
  });

  it("serves real blog articles as Markdown via the blogMarkdown callback", async () => {
    const seen: string[] = [];
    const blogMarkdown = async (pathname: string) => {
      seen.push(pathname);
      if (pathname === "/blog/radix-vs-aria")
        return '---\ntitle: "Radix vs Aria"\n---\n\n# Radix vs Aria\n\nBody.\n';
      return null;
    };
    const md = (path: string, method = "GET") =>
      handleAgentDiscovery(
        new Request(`https://kesai.dev${path}`, { method, headers: { Accept: "text/markdown" } }),
        path,
        { site: SITE, blogMarkdown },
      );

    const article = await md("/blog/radix-vs-aria");
    expect(article?.status).toBe(200);
    expect(article?.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(Number(article?.headers.get("x-markdown-tokens"))).toBeGreaterThan(0);
    expect(article?.headers.get("vary")).toBe("Accept");
    expect(await article?.text()).toContain("# Radix vs Aria\n\nBody.");

    const trailing = await md("/blog/radix-vs-aria/");
    expect(trailing?.status).toBe(200);
    expect(seen).toContain("/blog/radix-vs-aria");

    const missing = await md("/blog/does-not-exist");
    expect(missing?.status).toBe(404);
    expect(await missing?.text()).toContain("# Article not found");

    // With no CMS the index falls back to the generic blog page instead of a 404.
    const index = await md("/blog");
    expect(index?.status).toBe(200);
    expect(await index?.text()).toContain("# Kesai Blog");

    const head = await md("/blog/radix-vs-aria", "HEAD");
    expect(head?.status).toBe(200);
    expect(await head?.text()).toBe("");

    // The RSS feed is never negotiated to Markdown.
    expect(await md("/blog/rss.xml")).toBeNull();
  });

  it("lists the blog in the root Markdown index", async () => {
    const res = await handleAgentDiscovery(
      new Request("https://kesai.dev/", { headers: { Accept: "text/markdown" } }),
      "/",
      { site: SITE },
    );
    const body = (await res?.text()) ?? "";
    expect(body).toContain("[Blog](https://kesai.dev/blog)");
    expect(body).toContain("https://kesai.dev/blog/rss.xml");
  });

  it("handles OPTIONS preflight and rejects POST on discovery endpoints", async () => {
    const optRes = await handleAgentDiscovery(
      new Request("https://kesai.dev/.well-known/ai-catalog.json", { method: "OPTIONS" }),
      "/.well-known/ai-catalog.json",
      { site: SITE },
    );
    expect(optRes?.status).toBe(204);
    expect(optRes?.headers.get("access-control-allow-origin")).toBe("*");

    const postRes = await handleAgentDiscovery(
      new Request("https://kesai.dev/.well-known/api-catalog", { method: "POST" }),
      "/.well-known/api-catalog",
      { site: SITE },
    );
    expect(postRes?.status).toBe(405);
  });

  it("serves Poppy manifest at /.well-known/poppy.json with matching issuer binding", async () => {
    const poppyRes = await handleAgentDiscovery(
      new Request("https://kesai.dev/.well-known/poppy.json", {
        headers: { Accept: "application/json" },
      }),
      "/.well-known/poppy.json",
      { site: SITE },
    );
    expect(poppyRes?.status).toBe(200);
    expect(poppyRes?.headers.get("content-type")).toContain("application/json");
    expect(poppyRes?.headers.get("access-control-allow-origin")).toBe("*");
    const poppy = (await poppyRes?.json()) as {
      protocol_version: string;
      organization: { name: string; domain: string };
      auth: { issuer: string };
      apis: Array<{ type: string; url: string; description: string }>;
      web: Record<string, unknown>;
    };
    expect(poppy.protocol_version).toBe("0.1");
    expect(poppy.organization).toEqual({ name: "Kesai", domain: "kesai.dev" });
    expect(poppy.auth.issuer).toBe("https://kesai.dev");
    expect(poppy.apis.length).toBeGreaterThanOrEqual(2);
    expect(poppy.apis.some((a) => a.type === "mcp" && a.url === "https://mcp.kesai.dev/mcp")).toBe(
      true,
    );
    expect(poppy.web).toEqual({});
  });

  it("serves Auth.md OAuth Protected Resource, Authorization Server with agent_auth + poppy_domains, and /auth.md", async () => {
    const prmRes = await handleAgentDiscovery(
      new Request("https://kesai.dev/.well-known/oauth-protected-resource"),
      "/.well-known/oauth-protected-resource",
      { site: SITE },
    );
    expect(prmRes?.status).toBe(200);
    const prm = (await prmRes?.json()) as {
      resource: string;
      authorization_servers: string[];
      scopes_supported: string[];
      bearer_methods_supported: string[];
    };
    expect(prm.resource).toBe("https://kesai.dev");
    expect(prm.authorization_servers).toEqual(["https://kesai.dev"]);
    expect(prm.scopes_supported).toContain("mcp:read");
    expect(prm.bearer_methods_supported).toContain("header");

    for (const path of [
      "/.well-known/oauth-authorization-server",
      "/.well-known/openid-configuration",
    ]) {
      const asRes = await handleAgentDiscovery(new Request(`https://kesai.dev${path}`), path, {
        site: SITE,
      });
      expect(asRes?.status).toBe(200);
      const asBody = (await asRes?.json()) as {
        issuer: string;
        poppy_domains: string[];
        token_endpoint: string;
        revocation_endpoint: string;
        jwks_uri: string;
        agent_auth: {
          skill: string;
          register_uri: string;
          claim_uri: string;
          revocation_uri: string;
          identity_types_supported: string[];
          anonymous: { credential_types_supported: string[] };
        };
      };
      expect(asBody.issuer).toBe("https://kesai.dev");
      expect(asBody.poppy_domains).toContain("kesai.dev");
      expect(asBody.token_endpoint).toBe("https://kesai.dev/oauth/token");
      expect(asBody.revocation_endpoint).toBe("https://kesai.dev/oauth/revoke");
      expect(asBody.jwks_uri).toBe("https://clerk.kesai.dev/.well-known/jwks.json");
      expect(asBody.agent_auth.skill).toBe("https://kesai.dev/auth.md");
      expect(asBody.agent_auth.register_uri).toBe("https://kesai.dev/api/agent/auth");
      expect(asBody.agent_auth.claim_uri).toBe("https://kesai.dev/api/agent/claim");
      expect(asBody.agent_auth.revocation_uri).toBe("https://kesai.dev/oauth/revoke");
      expect(asBody.agent_auth.identity_types_supported).toContain("anonymous");
      expect(asBody.agent_auth.anonymous.credential_types_supported).toContain("bearer_token");
    }

    const authMdRes = await handleAgentDiscovery(
      new Request("https://kesai.dev/auth.md"),
      "/auth.md",
      { site: SITE },
    );
    expect(authMdRes?.status).toBe(200);
    expect(authMdRes?.headers.get("content-type")).toContain("text/markdown");
    const authMd = (await authMdRes?.text()) ?? "";
    expect(authMd).toContain("# Kesai auth.md");
    expect(authMd).toContain("https://kesai.dev/api/agent/auth");
    expect(authMd).toContain("https://kesai.dev/oauth/token");
    expect(authMd).toContain("https://kesai.dev/oauth/revoke");
    expect(authMd).toContain("https://mcp.kesai.dev/.well-known/oauth-protected-resource");
  });
});

describe("WebMCP tool registration", () => {
  it("registers tools with an AbortSignal and aborts on cleanup", () => {
    const registered: Array<{ tool: WebMcpToolDefinition; signal?: AbortSignal }> = [];
    const cleanup = registerWebMcpTools({
      registerTool: (tool, options) => {
        registered.push({ tool, signal: options?.signal });
        return Promise.resolve();
      },
    });
    expect(registered.map((r) => r.tool.name)).toEqual([
      "search_components",
      "open_comparison",
      "open_library",
      "list_discovery_endpoints",
    ]);
    expect(registered[0]?.signal?.aborted).toBe(false);
    cleanup();
    expect(registered[0]?.signal?.aborted).toBe(true);
  });
});

describe("/mcp on the site origin", () => {
  const BROWSER_ACCEPT =
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8";

  it("sends a browser to the MCP setup section of the home page", async () => {
    const req = new Request("https://kesai.dev/mcp", { headers: { Accept: BROWSER_ACCEPT } });
    const res = await handleAgentDiscovery(req, "/mcp", { site: SITE });
    expect(res?.status).toBe(302);
    expect(res?.headers.get("location")).toBe("https://kesai.dev/#mcp");
    expect(res?.headers.get("cache-control")).toBe("public, max-age=300");
  });

  it("also redirects HEAD from a browser and tolerates a trailing slash", async () => {
    const req = new Request("https://kesai.dev/mcp/", {
      method: "HEAD",
      headers: { Accept: BROWSER_ACCEPT },
    });
    const res = await handleAgentDiscovery(req, "/mcp/", { site: SITE });
    expect(res?.status).toBe(302);
    expect(res?.headers.get("location")).toBe("https://kesai.dev/#mcp");
  });

  it("307s an MCP client POST to the hosted endpoint, keeping the method and body", async () => {
    const req = new Request("https://kesai.dev/mcp", {
      method: "POST",
      headers: {
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
    });
    const res = await handleAgentDiscovery(req, "/mcp", { site: SITE });
    expect(res?.status).toBe(307);
    expect(res?.headers.get("location")).toBe("https://mcp.kesai.dev/mcp");
    expect(res?.headers.get("content-type")).toContain("application/json");
    expect(res?.headers.get("cache-control")).toBe("public, max-age=300");
    expect(res?.headers.get("access-control-allow-origin")).toBe("*");
    const body = (await res?.json()) as { redirect: string; message: string };
    expect(body.redirect).toBe("https://mcp.kesai.dev/mcp");
    expect(body.message).toContain("https://mcp.kesai.dev/mcp");
  });

  it("307s a non-HTML GET (curl, MCP clients) to the hosted endpoint", async () => {
    const req = new Request("https://kesai.dev/mcp", { headers: { Accept: "*/*" } });
    const res = await handleAgentDiscovery(req, "/mcp", { site: SITE });
    expect(res?.status).toBe(307);
    expect(res?.headers.get("location")).toBe("https://mcp.kesai.dev/mcp");
    const body = (await res?.json()) as { redirect: string };
    expect(body.redirect).toBe("https://mcp.kesai.dev/mcp");
  });

  it("307s DELETE and HEAD without a body", async () => {
    const del = await handleAgentDiscovery(
      new Request("https://kesai.dev/mcp", { method: "DELETE" }),
      "/mcp",
      { site: SITE },
    );
    expect(del?.status).toBe(307);
    expect(del?.headers.get("location")).toBe("https://mcp.kesai.dev/mcp");
    const head = await handleAgentDiscovery(
      new Request("https://kesai.dev/mcp", { method: "HEAD" }),
      "/mcp",
      { site: SITE },
    );
    expect(head?.status).toBe(307);
    expect(await head?.text()).toBe("");
  });

  it("answers CORS preflight with the MCP methods and headers", async () => {
    const req = new Request("https://kesai.dev/mcp", {
      method: "OPTIONS",
      headers: {
        Origin: "https://example.com",
        "Access-Control-Request-Method": "POST",
      },
    });
    const res = await handleAgentDiscovery(req, "/mcp", { site: SITE });
    expect(res?.status).toBe(204);
    expect(res?.headers.get("access-control-allow-origin")).toBe("*");
    const methods = res?.headers.get("access-control-allow-methods") ?? "";
    for (const m of ["GET", "HEAD", "POST", "DELETE", "OPTIONS"]) expect(methods).toContain(m);
    expect(res?.headers.get("access-control-allow-headers")).toBe(
      "Accept, Authorization, Content-Type, Mcp-Session-Id, Mcp-Protocol-Version",
    );
  });

  it("never redirects to itself when the MCP URL points back at the site", async () => {
    const req = new Request("https://kesai.dev/mcp", { method: "POST" });
    const res = await handleAgentDiscovery(req, "/mcp", {
      site: { ...SITE, mcpUrl: "https://kesai.dev/mcp" },
    });
    expect(res).toBeNull();
  });
});
