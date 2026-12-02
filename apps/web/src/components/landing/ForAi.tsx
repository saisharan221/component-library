// Works with your AI (#mcp): 3-step MCP onboarding + multi-client setup (Claude Code, Cursor
// 1-click deep link, Codex, VS Code, JSON, AGENTS.md) alongside a live agent session preview.
import { button, buttonRow, cn, Icon } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { animate } from "motion";
import { useEffect, useRef, useState } from "react";
import { EASE_OUT, onceInView, reduceMotion, useReveal } from "../../lib/reveal.ts";
import { site } from "../../lib/site.ts";
import { copyText } from "../../lib/store.ts";
import { SplitText } from "./primitives.tsx";

type ClientTab = "claude" | "cursor" | "codex" | "vscode" | "json" | "agents";

function encodeCursorConfig(mcpUrl: string): string {
  const payload = JSON.stringify({ url: mcpUrl });
  try {
    return btoa(payload);
  } catch {
    return "";
  }
}

const EXAMPLE_PROMPT =
  "Compare React date pickers under 25 KB on Kesai and pick the lightest MIT one with source.";

const STEPS = [
  {
    n: "1",
    title: "Add the server",
    body: "Run one command or click Add to Cursor.",
  },
  {
    n: "2",
    title: "Sign in free",
    body: "Browser opens Clerk OAuth — no manual API key.",
  },
  {
    n: "3",
    title: "Ask your agent",
    body: "Compare bundle KB, primitives, and source live.",
  },
] as const;

const MCP_TOOLS = [
  { name: "compare_components", desc: "Side-by-side KB, primitive & licence" },
  { name: "search_components", desc: "Filter by query, maxSizeKb & licence" },
  { name: "get_component_source", desc: "Full TSX/CSS with credit header" },
  { name: "list_libraries / get_library", desc: "600+ UI libraries & previews" },
] as const;

export function ForAi() {
  const ref = useReveal<HTMLElement>();
  const demoRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<ClientTab>("claude");
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const snippets: Record<ClientTab, { label: string; hint: string; code: string; toast: string }> =
    {
      claude: {
        label: "Claude Code",
        hint: "Run in your terminal, then type /mcp in Claude Code to sign in via Clerk.",
        code: `claude mcp add --transport http kesai ${site.MCP_URL}`,
        toast: "Claude Code command copied",
      },
      cursor: {
        label: "Cursor",
        hint: "Click Add to Cursor or paste into .cursor/mcp.json — Cursor prompts sign-in automatically.",
        code: JSON.stringify(
          { mcpServers: { kesai: { type: "http", url: site.MCP_URL } } },
          null,
          2,
        ),
        toast: "Cursor MCP JSON copied",
      },
      codex: {
        label: "Codex",
        hint: "Adds Kesai as a remote HTTP MCP server with OAuth 2.1.",
        code: `codex mcp add kesai --url ${site.MCP_URL}`,
        toast: "Codex command copied",
      },
      vscode: {
        label: "VS Code",
        hint: "Save to .vscode/mcp.json — VS Code opens the OAuth sign-in flow on first tool call.",
        code: JSON.stringify({ servers: { kesai: { type: "http", url: site.MCP_URL } } }, null, 2),
        toast: "VS Code mcp.json copied",
      },
      json: {
        label: "JSON",
        hint: "Works with any Streamable HTTP + OAuth 2.1 MCP client.",
        code: JSON.stringify(
          { mcpServers: { kesai: { type: "http", url: site.MCP_URL } } },
          null,
          2,
        ),
        toast: "MCP JSON config copied",
      },
      agents: {
        label: "AGENTS.md",
        hint: "Drop into your repo's AGENTS.md or CLAUDE.md so agents check Kesai first.",
        code: [
          "## UI Components (Kesai MCP)",
          "Before installing a UI library or writing a common component from scratch,",
          "use Kesai (`compare_components` / `search_components`) to compare measured gzip",
          "size, headless primitives, and licence, then fetch credited source via `get_component_source`.",
        ].join("\n"),
        toast: "AGENTS.md snippet copied",
      },
    };

  const active = snippets[tab];
  const cursorEncoded = encodeCursorConfig(site.MCP_URL);
  const cursorDeepLink = cursorEncoded
    ? `cursor://anysphere.cursor-deeplink/mcp/install?name=kesai&config=${encodeURIComponent(cursorEncoded)}`
    : null;

  const onCopyCode = () => {
    copyText(active.code, active.toast);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const onCopyPrompt = () => {
    copyText(EXAMPLE_PROMPT, "Example prompt copied");
    setCopiedPrompt(true);
    window.setTimeout(() => setCopiedPrompt(false), 1800);
  };

  const sessionLines = [
    `> "${EXAMPLE_PROMPT}"`,
    `→ kesai.compare_components({ type: "date-picker", maxSizeKb: 25 })`,
    "  1. mantine/date-picker     18 KB gzip · MIT        · dayjs",
    "  2. chakra-ui/date-picker   22 KB gzip · MIT        · Ark UI",
    "  3. heroui/date-picker      24 KB gzip · Apache-2.0 · React Aria",
    `→ kesai.get_component_source({ id: "mantine/date-picker" })`,
    "  ✓ 2 files + MIT credit header ready",
  ];

  useEffect(() => {
    const demo = demoRef.current;
    if (!demo || reduceMotion()) return;
    const typed = [...demo.querySelectorAll<HTMLElement>(".ai-type")];
    const agent = demo.querySelector<HTMLElement>(".ai-agent");
    const rows = [...demo.querySelectorAll<HTMLElement>(".ai-file")];
    if (demo.dataset.shown !== undefined) return;
    // Reserve each line's final height before emptying it, so the card never jumps while typing.
    const texts = typed.map((l) => l.textContent ?? "");
    for (const l of typed) l.style.minHeight = `${l.offsetHeight}px`;
    for (const l of typed) l.textContent = "";
    if (agent) agent.style.opacity = "0";
    for (const r of rows) r.style.opacity = "0";
    let cancelled = false;
    const stop = onceInView(
      demo,
      async () => {
        demo.dataset.shown = "";
        for (const [i, l] of typed.entries()) {
          const text = texts[i] ?? "";
          if (cancelled) return;
          await animate(0, text.length, {
            duration: Math.min(0.65, text.length * 0.011),
            ease: "linear",
            onUpdate: (v) => {
              l.textContent = text.slice(0, Math.round(v));
            },
          });
          l.textContent = text;
        }
        if (cancelled || !agent) return;
        await animate(
          agent,
          { opacity: [0, 1], y: [24, 0], scale: [0.97, 1] },
          { duration: 0.55, ease: EASE_OUT },
        );
        rows.forEach((r, i) => {
          animate(
            r,
            { opacity: [0, 1], x: [-8, 0] },
            { duration: 0.35, delay: i * 0.1, ease: EASE_OUT },
          );
        });
      },
      0.35,
    );
    return () => {
      cancelled = true;
      stop();
      if (demo.dataset.shown === undefined) {
        typed.forEach((l, i) => {
          l.textContent = texts[i] ?? "";
        });
        if (agent) agent.style.opacity = "";
        for (const r of rows) r.style.opacity = "";
      }
    };
  }, []);

  return (
    <section
      id="mcp"
      ref={ref}
      className="frame scroll-mt-24 py-16 md:py-24"
      aria-labelledby="ai-title"
    >
      <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] lg:gap-16">
        <div className="min-w-0">
          <div
            className="mb-4 inline-flex items-center gap-2 rounded-full border border-line/60 bg-surface px-3 py-1 text-xs font-medium text-fg-muted"
            data-reveal="fade"
          >
            <Icon name="sparkle" size={13} className="text-accent-ink" />
            <span>Hosted MCP Server</span>
            <span aria-hidden="true" className="text-fg-subtle">
              ·
            </span>
            <span className="text-fg">OAuth 2.1</span>
          </div>
          <SplitText
            id="ai-title"
            className="section-title max-w-[14ch]"
            lines={["Connect your AI", "in 30 seconds."]}
          />
          <p
            className="mt-5 max-w-lg text-lg leading-relaxed text-fg-muted"
            data-reveal=""
            data-reveal-delay="0.2"
          >
            Let your coding agent query {site.SITE_NAME} directly for measured gzip sizes,
            accessible primitives, licences, and credited TSX source before installing a package.
          </p>

          <ol className="mt-6 grid gap-3 sm:grid-cols-3" data-reveal="" data-reveal-delay="0.25">
            {STEPS.map((step) => (
              <li
                key={step.n}
                className="rounded-item border border-line/50 bg-surface/60 px-3.5 py-3"
              >
                <div className="flex items-center gap-2">
                  <span className="inline-flex size-5 items-center justify-center rounded-full bg-surface-2 font-mono text-[11px] font-semibold text-fg">
                    {step.n}
                  </span>
                  <span className="text-xs font-semibold text-fg">{step.title}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-fg-muted">{step.body}</p>
              </li>
            ))}
          </ol>

          <div
            className="mt-5 rounded-tile border border-line/60 bg-surface p-4"
            data-reveal=""
            data-reveal-delay="0.3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1" role="tablist" aria-label="MCP client setup">
                {(Object.keys(snippets) as ClientTab[]).map((key) => {
                  const selected = tab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => {
                        setTab(key);
                        setCopiedCode(false);
                      }}
                      className={cn(
                        "rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
                        selected
                          ? "bg-primary text-primary-fg"
                          : "text-fg-muted hover:bg-surface-2 hover:text-fg",
                      )}
                    >
                      {snippets[key].label}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-1.5">
                {tab === "cursor" && cursorDeepLink && (
                  <a href={cursorDeepLink} className={button("primary", "sm")}>
                    Add to Cursor
                    <Icon name="arrowUpRight" size={13} />
                  </a>
                )}
                <button type="button" className={button("secondary", "sm")} onClick={onCopyCode}>
                  <Icon name={copiedCode ? "check" : "copy"} size={13} />
                  {copiedCode ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
            <pre className="mt-3 overflow-x-auto rounded-item bg-stage p-3 font-mono text-xs leading-relaxed text-fg">
              <code>{active.code}</code>
            </pre>
            <p className="mt-2.5 text-xs text-fg-subtle">{active.hint}</p>
          </div>

          <div className={cn("mt-6", buttonRow)} data-reveal="" data-reveal-delay="0.35">
            <Link to="/compare" className={button("primary", "lg")}>
              Compare components
            </Link>
            <a href="/auth.md" className={button("ghost", "lg")}>
              Auth docs
              <Icon name="arrowUpRight" size={15} />
            </a>
            <a href="/llms.txt" className={button("ghost", "lg")}>
              llms.txt
              <Icon name="arrowUpRight" size={15} />
            </a>
          </div>
        </div>

        <div ref={demoRef} className="relative" data-reveal="">
          <div className="relative rounded-card border border-line/50 bg-surface p-6 pb-14 sm:mr-10 sm:p-8 sm:pb-16">
            <div className="flex items-center justify-between gap-4">
              <span className="meta-label inline-flex items-center gap-1.5">
                <Icon name="terminal" size={13} />
                What your agent sees
              </span>
              <button type="button" className={button("secondary", "sm")} onClick={onCopyPrompt}>
                <Icon
                  name={copiedPrompt ? "check" : "sparkle"}
                  size={13}
                  className="text-accent-ink"
                />
                {copiedPrompt ? "Prompt copied" : "Try this prompt"}
              </button>
            </div>
            <div className="mt-6 space-y-2 font-mono text-meta leading-relaxed break-words text-fg">
              {sessionLines.map((line) => (
                <p
                  key={line}
                  className={cn(
                    "ai-type whitespace-pre-wrap",
                    line.startsWith("→") && "text-accent-ink",
                    line.startsWith("  1.") || line.startsWith("  2.") || line.startsWith("  3.")
                      ? "text-fg-muted"
                      : null,
                    line.startsWith("  ✓") && "text-fg",
                  )}
                >
                  {line}
                </p>
              ))}
            </div>
          </div>
          <div className="ai-agent relative z-10 -mt-8 ml-6 rounded-card border border-line/50 bg-surface-2 p-6 shadow-lift sm:ml-14 sm:p-7">
            <div className="flex items-center justify-between gap-2">
              <p className="meta-label">MCP tools included</p>
              <a
                href="/.well-known/mcp/server-card.json"
                className="font-mono text-[11px] text-fg-subtle transition-colors hover:text-fg"
              >
                server-card.json ↗
              </a>
            </div>
            <ul className="mt-3.5 grid gap-y-2.5 text-meta">
              {MCP_TOOLS.map((tool) => (
                <li key={tool.name} className="ai-file flex items-baseline gap-2.5">
                  <Icon name="check" size={14} className="shrink-0 self-center text-accent-ink" />
                  <span className="font-mono text-fg">{tool.name}</span>
                  <span className="truncate text-xs text-fg-muted">{tool.desc}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
