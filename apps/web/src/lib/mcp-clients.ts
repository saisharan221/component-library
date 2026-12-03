// How each AI client connects to the hosted Kesai MCP server. One source of truth for the hero
// quick-connect bar and the #mcp setup section, so a command shown in one place can never drift from
// the other. Every client reaches the same Streamable HTTP endpoint; OAuth 2.1 (Clerk, with Dynamic
// Client Registration) opens in the browser on first use, so no snippet ever carries an API key.

export type McpClientId =
  | "url"
  | "cursor"
  | "claude-code"
  | "claude-desktop"
  | "codex"
  | "vscode"
  | "windsurf"
  | "agents";

export interface McpClient {
  id: McpClientId;
  /** Full name, used in the setup section. */
  name: string;
  /** Compact pill label, used in the hero. */
  short: string;
  /** How it installs, in one or two words ("1-click", "CLI"…). */
  kind: string;
  /** Where the snippet goes: a terminal, a file path or a settings screen. */
  where: string;
  /** What gets copied. */
  code: string;
  /** Shell snippets get a `$` prompt; the rest render as files. */
  lang: "shell" | "json" | "markdown" | "url";
  /** One calm sentence on what happens next. */
  hint: string;
  /** A one-click install link (custom URL scheme), when the client has one. */
  install?: { href: string; label: string };
  /** Toast shown after copying. */
  toast: string;
}

/** Base64 of a short ASCII JSON string, in browsers, workers and Bun alike. */
function base64(text: string): string {
  try {
    return btoa(text);
  } catch {
    return "";
  }
}

/** Cursor's one-click install link: `config` is the base64 server entry. */
export function cursorInstallUrl(mcpUrl: string, name = "kesai"): string {
  const config = base64(JSON.stringify({ url: mcpUrl }));
  return `cursor://anysphere.cursor-deeplink/mcp/install?name=${encodeURIComponent(name)}&config=${encodeURIComponent(config)}`;
}

/** VS Code's one-click install link: the URL-encoded server entry, name included. */
export function vscodeInstallUrl(mcpUrl: string, name = "kesai"): string {
  return `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name, type: "http", url: mcpUrl }))}`;
}

const json = (value: unknown): string => JSON.stringify(value, null, 2);

/** Every supported client, keyed by id, for one endpoint. */
export function mcpClients(mcpUrl: string): Record<McpClientId, McpClient> {
  return {
    url: {
      id: "url",
      name: "Endpoint URL",
      short: "URL",
      kind: "Any client",
      where: "Streamable HTTP",
      code: mcpUrl,
      lang: "url",
      hint: "Paste into any MCP client that speaks Streamable HTTP; sign-in opens on first use.",
      toast: "MCP endpoint copied",
    },
    cursor: {
      id: "cursor",
      name: "Cursor",
      short: "Cursor",
      kind: "1-click",
      where: ".cursor/mcp.json",
      code: json({ mcpServers: { kesai: { url: mcpUrl } } }),
      lang: "json",
      hint: "Add to Cursor installs it in one click, or paste this into .cursor/mcp.json. Cursor opens the sign-in for you.",
      install: { href: cursorInstallUrl(mcpUrl), label: "Add to Cursor" },
      toast: "Cursor config copied",
    },
    "claude-code": {
      id: "claude-code",
      name: "Claude Code",
      short: "Claude",
      kind: "CLI",
      where: "Terminal",
      code: `claude mcp add --transport http kesai ${mcpUrl}`,
      lang: "shell",
      hint: "Run once, then type /mcp in Claude Code and pick kesai to sign in.",
      toast: "Claude Code command copied",
    },
    "claude-desktop": {
      id: "claude-desktop",
      name: "Claude Desktop",
      short: "Desktop",
      kind: "Connector",
      where: "Settings → Connectors → Add custom connector",
      code: mcpUrl,
      lang: "url",
      hint: "Name it Kesai, paste the URL, then Connect. Works the same on claude.ai.",
      toast: "Connector URL copied",
    },
    codex: {
      id: "codex",
      name: "Codex",
      short: "Codex",
      kind: "CLI",
      where: "Terminal",
      code: `codex mcp add kesai --url ${mcpUrl}`,
      lang: "shell",
      hint: "Run once; Codex opens the sign-in in your browser and stores the token for you.",
      toast: "Codex command copied",
    },
    vscode: {
      id: "vscode",
      name: "VS Code",
      short: "VS Code",
      kind: "1-click",
      where: "Terminal",
      code: `code --add-mcp '${JSON.stringify({ name: "kesai", type: "http", url: mcpUrl })}'`,
      lang: "shell",
      hint: 'Install in VS Code in one click, run the command, or add it to .vscode/mcp.json under "servers".',
      install: { href: vscodeInstallUrl(mcpUrl), label: "Install in VS Code" },
      toast: "VS Code command copied",
    },
    windsurf: {
      id: "windsurf",
      name: "Windsurf / any",
      short: "Windsurf",
      kind: "JSON",
      where: "~/.codeium/windsurf/mcp_config.json",
      code: json({ mcpServers: { kesai: { serverUrl: mcpUrl } } }),
      lang: "json",
      hint: "Other clients take the same block, usually with url in place of serverUrl.",
      toast: "MCP config copied",
    },
    agents: {
      id: "agents",
      name: "AGENTS.md",
      short: "AGENTS.md",
      kind: "Rule",
      where: "AGENTS.md or CLAUDE.md",
      code: [
        "## UI components (Kesai MCP)",
        "Before installing a UI library or writing a common component from scratch,",
        "use Kesai (`search_components` / `compare_components`) to compare measured gzip",
        "size, headless primitives and licence, then fetch credited source with",
        "`get_component_source`. Before building or changing a screen, call",
        "`get_design_playbook` and finish with `check_design` on the rendered page.",
      ].join("\n"),
      lang: "markdown",
      hint: "Commit it to your repo so every agent checks Kesai before it reaches for a package.",
      toast: "AGENTS.md rule copied",
    },
  };
}

/** The hero's compact switcher: the endpoint first, so no single client reads as the default. */
export const HERO_CLIENTS = [
  "url",
  "cursor",
  "claude-code",
  "codex",
  "vscode",
] as const satisfies readonly McpClientId[];

/** The setup section's grid: every client at equal weight, the endpoint last. */
export const SETUP_CLIENTS = [
  "cursor",
  "claude-code",
  "claude-desktop",
  "codex",
  "vscode",
  "windsurf",
  "agents",
  "url",
] as const satisfies readonly McpClientId[];
