// Works with your AI: multi-client MCP setup (Claude Code, Cursor 1-click deep link, Codex, JSON,
// AGENTS.md rule) alongside the live /llms.txt and JSON-LD cards.
import { button, buttonRow, cn, Icon } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { animate } from "motion";
import { useEffect, useRef, useState } from "react";
import { EASE_OUT, onceInView, reduceMotion, useReveal } from "../../lib/reveal.ts";
import { site } from "../../lib/site.ts";
import { copyText } from "../../lib/store.ts";
import { SplitText } from "./primitives.tsx";

const absolute = (path: string) => {
  try {
    return new URL(path, site.SITE_URL).toString();
  } catch {
    return path;
  }
};

type ClientTab = "claude" | "cursor" | "codex" | "json" | "agents";

function encodeCursorConfig(mcpUrl: string): string {
  const payload = JSON.stringify({ url: mcpUrl });
  try {
    return btoa(payload);
  } catch {
    return "";
  }
}

export function ForAi() {
  const ref = useReveal<HTMLElement>();
  const demoRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<ClientTab>("claude");
  const llmsUrl = absolute("/llms.txt");

  const snippets: Record<ClientTab, { label: string; code: string; toast: string }> = {
    claude: {
      label: "Claude Code",
      code: `claude mcp add --transport http kesai ${site.MCP_URL}`,
      toast: "Claude Code command copied",
    },
    cursor: {
      label: "Cursor",
      code: JSON.stringify({ mcpServers: { kesai: { type: "http", url: site.MCP_URL } } }, null, 2),
      toast: "Cursor MCP JSON copied",
    },
    codex: {
      label: "Codex",
      code: `codex mcp add kesai --url ${site.MCP_URL}`,
      toast: "Codex command copied",
    },
    json: {
      label: "JSON",
      code: JSON.stringify({ mcpServers: { kesai: { type: "http", url: site.MCP_URL } } }, null, 2),
      toast: "MCP JSON config copied",
    },
    agents: {
      label: "AGENTS.md",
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

  const lines = [
    `# ${site.SITE_NAME}`,
    `> ${site.SITE_TAGLINE}`,
    "## Pages",
    `- [Compare components](${absolute("/compare")})`,
    `- [Libraries](${absolute("/libraries")})`,
    `- [Sitemap](${absolute("/sitemap.xml")})`,
    "## MCP",
    `- [Remote MCP server](${site.MCP_URL})`,
  ];
  const jsonLd = [
    `"@type": "WebSite",`,
    `"name": ${JSON.stringify(site.SITE_NAME)},`,
    `"url": ${JSON.stringify(absolute("/"))}`,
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
            duration: Math.min(0.9, text.length * 0.014),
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
          { duration: 0.6, ease: EASE_OUT },
        );
        rows.forEach((r, i) => {
          animate(
            r,
            { opacity: [0, 1], x: [-8, 0] },
            { duration: 0.4, delay: i * 0.12, ease: EASE_OUT },
          );
        });
      },
      0.45,
    );
    return () => {
      cancelled = true;
      stop();
      // Not yet played: put everything back so nothing stays hidden.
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
    <section ref={ref} className="frame py-16 md:py-24" aria-labelledby="ai-title">
      <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-20">
        <div className="min-w-0">
          <SplitText
            id="ai-title"
            className="section-title max-w-[12ch]"
            lines={["Works with your AI."]}
          />
          <p
            className="mt-6 max-w-md text-lg leading-relaxed text-fg-muted"
            data-reveal=""
            data-reveal-delay="0.25"
          >
            Connect the hosted {site.SITE_NAME} MCP server in one line — sign in free with Clerk
            OAuth (no manual API key) — so your coding agent compares real bundle sizes, primitives,
            and licences before installing a component.
          </p>

          <div
            className="mt-7 rounded-tile border border-line/60 bg-surface p-4"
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
                      onClick={() => setTab(key)}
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
                <button
                  type="button"
                  className={button("secondary", "sm")}
                  onClick={() => copyText(active.code, active.toast)}
                >
                  <Icon name="copy" size={13} />
                  Copy
                </button>
              </div>
            </div>
            <pre className="mt-3 overflow-x-auto rounded-item bg-stage p-3 font-mono text-xs leading-relaxed text-fg">
              <code>{active.code}</code>
            </pre>
          </div>

          <div className={cn("mt-7", buttonRow)} data-reveal="" data-reveal-delay="0.35">
            <Link to="/compare" className={button("primary", "lg")}>
              Find a component
            </Link>
            <a href="/llms.txt" className={button("ghost", "lg")}>
              llms.txt
              <Icon name="arrowUpRight" size={15} />
            </a>
            <a href="/sitemap.xml" className={button("ghost", "lg")}>
              Sitemap
              <Icon name="arrowUpRight" size={15} />
            </a>
          </div>
        </div>
        <div ref={demoRef} className="relative" data-reveal="">
          <div className="relative rounded-card bg-surface p-6 pb-14 sm:mr-12 sm:p-8 sm:pb-16">
            <div className="flex items-center justify-between gap-4">
              <a href="/llms.txt" className="meta-label hover:text-fg">
                /llms.txt
              </a>
              <button
                type="button"
                className={button("secondary", "sm")}
                onClick={() => copyText(llmsUrl, "llms.txt URL copied")}
              >
                <Icon name="sparkle" size={14} className="text-accent-ink" />
                Copy llms.txt URL
              </button>
            </div>
            <div className="mt-6 space-y-2 font-mono text-meta leading-relaxed break-all text-fg">
              {lines.map((line) => (
                <p key={line} className={cn("ai-type", line.startsWith("-") && "text-fg-muted")}>
                  {line}
                </p>
              ))}
            </div>
          </div>
          <div className="ai-agent relative z-10 -mt-8 ml-6 rounded-card bg-surface-2 p-6 shadow-lift sm:ml-16 sm:p-7">
            <p className="meta-label">JSON-LD on every page</p>
            <ul className="mt-3.5 grid gap-y-2.5 font-mono text-meta">
              {jsonLd.map((f) => (
                <li key={f} className="ai-file flex items-center gap-2.5 text-fg-muted">
                  <Icon name="check" size={14} className="shrink-0 text-accent-ink" />
                  <span className="truncate">{f}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
