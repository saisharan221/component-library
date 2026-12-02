/**
 * WebMCP browser tool registration (https://webmachinelearning.github.io/webmcp/).
 *
 * Feature-detects `document.modelContext` first and falls back to `navigator.modelContext`
 * (older Chrome builds). Returns an unregister cleanup function backed by an `AbortController`.
 */

import { site } from "./site.ts";

export interface WebMcpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => Promise<unknown> | unknown;
}

export interface ModelContextLike {
  registerTool: (
    tool: WebMcpToolDefinition,
    options?: { signal?: AbortSignal },
  ) => Promise<void> | void;
}

declare global {
  interface Document {
    modelContext?: ModelContextLike;
  }
  interface Navigator {
    modelContext?: ModelContextLike;
  }
}

declare module "react" {
  interface FormHTMLAttributes<T> {
    toolname?: string;
    tooldescription?: string;
  }
  interface InputHTMLAttributes<T> {
    toolparamdescription?: string;
  }
  interface TextareaHTMLAttributes<T> {
    toolparamdescription?: string;
  }
}

function getModelContext(): ModelContextLike | null {
  if (typeof document !== "undefined" && document.modelContext?.registerTool) {
    return document.modelContext;
  }
  if (typeof navigator !== "undefined" && navigator.modelContext?.registerTool) {
    return navigator.modelContext;
  }
  return null;
}

function slugParam(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "");
}

export function createWebMcpTools(): WebMcpToolDefinition[] {
  const baseUrl = site.SITE_URL.replace(/\/+$/, "");
  return [
    {
      name: "search_components",
      description:
        "Search Kesai for open-source UI component libraries, component types, and live measured previews.",
      inputSchema: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description:
              "Search term such as a component type (dialog, date picker, tabs) or library name (shadcn, mui, mantine).",
          },
        },
        required: ["query"],
      },
      execute: async (args) => {
        const query = String(args.query ?? "")
          .trim()
          .slice(0, 64);
        if (!query) return { q: "", results: [] };
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
          headers: { accept: "application/json" },
        });
        if (!res.ok) {
          return { error: `Search failed with HTTP ${res.status}` };
        }
        return res.json();
      },
    },
    {
      name: "open_comparison",
      description:
        "Navigate to Kesai's live side-by-side comparison page for a UI component type (for example dialog, date-picker, button, tabs, table).",
      inputSchema: {
        type: "object",
        properties: {
          type: {
            type: "string",
            description: "Component type slug, such as dialog, date-picker, button, or tabs.",
          },
        },
        required: ["type"],
      },
      execute: async (args) => {
        const type = slugParam(args.type);
        if (!type) return { error: "Provide a valid component type slug." };
        const url = `/compare/${encodeURIComponent(type)}`;
        if (typeof window !== "undefined") {
          window.location.assign(url);
        }
        return { navigated: true, url: `${baseUrl}${url}` };
      },
    },
    {
      name: "open_library",
      description:
        "Navigate to a UI component library's page on Kesai to inspect its licence, stars, and measured previews.",
      inputSchema: {
        type: "object",
        properties: {
          slug: {
            type: "string",
            description: "Library slug, such as shadcn, mui, mantine, chakra-ui, or heroui.",
          },
        },
        required: ["slug"],
      },
      execute: async (args) => {
        const slug = slugParam(args.slug);
        if (!slug) return { error: "Provide a valid library slug." };
        const url = `/libraries/${encodeURIComponent(slug)}`;
        if (typeof window !== "undefined") {
          window.location.assign(url);
        }
        return { navigated: true, url: `${baseUrl}${url}` };
      },
    },
    {
      name: "list_discovery_endpoints",
      description:
        "Return Kesai's machine-readable agent discovery URLs (MCP endpoint, API catalog, OpenAPI spec, Agent Skills index, and ARD manifest).",
      inputSchema: {
        type: "object",
        properties: {},
      },
      execute: async () => ({
        siteUrl: baseUrl,
        mcp: site.MCP_URL,
        mcpServerCard: `${baseUrl}/.well-known/mcp/server-card.json`,
        apiCatalog: `${baseUrl}/.well-known/api-catalog`,
        openApi: `${baseUrl}/openapi.json`,
        agentSkills: `${baseUrl}/.well-known/agent-skills/index.json`,
        aiCatalog: `${baseUrl}/.well-known/ai-catalog.json`,
        searchForAgents: `${baseUrl}/.well-known/search?q={query}`,
        llmsTxt: `${baseUrl}/llms.txt`,
      }),
    },
  ];
}

/**
 * Register Kesai's WebMCP tools on `document.modelContext` (falling back to `navigator.modelContext`).
 * Returns a cleanup callback that aborts the registration signal to unregister all tools.
 */
export function registerWebMcpTools(contextOverride?: ModelContextLike | null): () => void {
  const modelContext = contextOverride === undefined ? getModelContext() : contextOverride;
  if (!modelContext?.registerTool) return () => {};

  const controller = new AbortController();
  const tools = createWebMcpTools();

  for (const tool of tools) {
    try {
      const maybePromise = modelContext.registerTool(tool, { signal: controller.signal });
      if (maybePromise && typeof maybePromise.catch === "function") {
        maybePromise.catch(() => {
          // Ignore duplicate-registration or unsupported-environment rejections.
        });
      }
    } catch {
      // Ignore synchronous errors from experimental browser implementations.
    }
  }

  return () => {
    controller.abort();
  };
}
