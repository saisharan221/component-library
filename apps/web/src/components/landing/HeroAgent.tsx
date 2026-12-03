// Hero MCP bar: "Kesai works inside your AI agent", said with the agents' own icons and the exact
// line to paste. One frame, one row on desktop: pick an agent on the left, its command (or Cursor's
// one-click install) on the right, Copy at the end. The full setup for every client lives in #mcp.
import { button, cn, Icon } from "@cc/ui";
import { useState } from "react";
import { HERO_CLIENTS, mcpClients } from "../../lib/mcp-clients.ts";
import { site } from "../../lib/site.ts";
import { ClientMark } from "./ClientMark.tsx";
import { tabKeys, useCopied } from "./mcp-ui.ts";

type HeroClient = (typeof HERO_CLIENTS)[number];

const clients = mcpClients(site.MCP_URL);

export function HeroAgent() {
  const [active, setActive] = useState<HeroClient>("claude-code");
  const { copied, copy, reset } = useCopied();
  const client = clients[active];
  const select = (id: HeroClient) => {
    setActive(id);
    reset();
  };

  return (
    <div className="mt-9 w-full max-w-full sm:w-[42rem]" data-reveal="" data-reveal-delay="0.72">
      <p className="mb-2.5 flex items-center gap-2 text-meta text-fg-muted">
        <span className="font-medium text-fg">Kesai MCP</span>
        <span>for your AI agent. Free, no API key.</span>
      </p>
      <div className="flex flex-col gap-1.5 rounded-tile bg-surface/90 p-1.5 shadow-tile backdrop-blur-md sm:flex-row sm:items-center">
        <div
          role="tablist"
          aria-label="Add Kesai to"
          className="flex shrink-0 items-center gap-0.5"
          onKeyDown={(e) => tabKeys(e, HERO_CLIENTS, active, select)}
        >
          {HERO_CLIENTS.map((id) => {
            const selected = id === active;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={`hero-agent-${id}`}
                aria-selected={selected}
                aria-controls="hero-agent-panel"
                aria-label={clients[id].name}
                title={clients[id].name}
                tabIndex={selected ? 0 : -1}
                onClick={() => select(id)}
                className={cn(
                  "grid size-10 place-items-center rounded-item transition-[background-color,box-shadow] duration-200",
                  selected
                    ? "bg-surface-3 shadow-[inset_0_0_0_1px_var(--line-strong)]"
                    : "hover:bg-surface-2",
                )}
              >
                <ClientMark id={id} size={22} className="rounded-[6px]" />
              </button>
            );
          })}
        </div>
        <div
          id="hero-agent-panel"
          role="tabpanel"
          aria-labelledby={`hero-agent-${active}`}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-item bg-stage py-1.5 pr-1.5 pl-3.5"
        >
          {active === "cursor" && client.install ? (
            <>
              <span className="min-w-0 flex-1 truncate text-meta text-fg-muted">
                One click, then Cursor opens the sign-in.
              </span>
              <a href={client.install.href} className={button("primary", "sm", "gap-1.5")}>
                {client.install.label}
                <Icon name="arrowRight" size={13} />
              </a>
            </>
          ) : (
            <>
              <code
                key={active}
                className="mcp-swap min-w-0 flex-1 truncate font-mono text-xs text-fg"
                title={client.code}
              >
                {client.lang === "shell" && <span className="text-fg-subtle select-none">$ </span>}
                {client.code}
              </code>
              <button
                type="button"
                onClick={() => copy(active, client.code, client.toast)}
                className={button("primary", "sm", "gap-1.5")}
                aria-label={`Copy ${client.name} ${client.lang === "url" ? "URL" : "command"}`}
              >
                <Icon name={copied === active ? "check" : "copy"} size={13} />
                <span aria-live="polite">{copied === active ? "Copied" : "Copy"}</span>
              </button>
            </>
          )}
        </div>
      </div>
      <a
        href="#mcp"
        className="group mt-2.5 inline-flex items-center gap-1 text-meta text-fg-subtle transition-colors hover:text-fg"
      >
        Every client and what your agent gets back
        <Icon
          name="arrowRight"
          size={12}
          className="transition-transform duration-200 group-hover:translate-x-0.5"
        />
      </a>
    </div>
  );
}
