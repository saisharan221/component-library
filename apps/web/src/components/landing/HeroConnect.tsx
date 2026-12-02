// Hero quick-connect: one calm bar under the CTAs that says "your tool works" in a glance. A short
// "Connect to your agent" label with an MCP tag names the widget, then a row of client pills (the endpoint first, so no single vendor reads as the default) over a single line
// that is either the exact command to copy or, for Cursor, a one-click install. A highlight travels
// between pills; everything else lives in #mcp.
import { button, cn, Icon } from "@cc/ui";
import { useEffect, useRef, useState } from "react";
import { HERO_CLIENTS, mcpClients } from "../../lib/mcp-clients.ts";
import { reduceMotion } from "../../lib/reveal.ts";
import { site } from "../../lib/site.ts";
import { ClientMark } from "./ClientMark.tsx";
import { tabKeys, useCopied } from "./mcp-ui.ts";

type HeroClient = (typeof HERO_CLIENTS)[number];

const clients = mcpClients(site.MCP_URL);

export function HeroConnect() {
  const [active, setActive] = useState<HeroClient>("url");
  const { copied, copy, reset } = useCopied();
  const tabsRef = useRef<HTMLDivElement>(null);
  const client = clients[active];

  // Place the travelling highlight under the selected pill (and keep it there across resizes).
  useEffect(() => {
    const list = tabsRef.current;
    if (!list) return;
    const place = () => {
      const tab = list.querySelector<HTMLElement>(`[data-tab="${active}"]`);
      if (!tab) return;
      list.style.setProperty("--pill-x", `${tab.offsetLeft}px`);
      list.style.setProperty("--pill-w", `${tab.offsetWidth}px`);
      list.setAttribute("data-pill-ready", "");
      // Keep the chosen pill in view when the row scrolls (narrow screens), without moving the page.
      const left = tab.offsetLeft - list.scrollLeft;
      if (left < 0 || left + tab.offsetWidth > list.clientWidth) {
        list.scrollTo({ left: tab.offsetLeft - 8, behavior: reduceMotion() ? "auto" : "smooth" });
      }
    };
    place();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(place);
    ro.observe(list);
    return () => ro.disconnect();
  }, [active]);

  const select = (id: HeroClient) => {
    setActive(id);
    reset();
  };

  // The full endpoint (scheme included) so it pastes as-is; the line truncates on narrow screens.
  const display = client.code;

  return (
    <div className="hero-connect w-full max-w-[36rem]" data-reveal="" data-reveal-delay="0.72">
      <p
        id="hero-connect-label"
        className="mb-2 flex min-w-0 items-center gap-2 pl-1 text-xs font-medium text-fg"
      >
        <span
          className="inline-flex h-5 shrink-0 items-center gap-1 rounded-full bg-accent-soft px-2 font-mono text-2xs font-semibold tracking-wide text-accent-ink"
          title="Model Context Protocol"
        >
          <span aria-hidden="true" className="size-1.5 rounded-full bg-accent-ink" />
          MCP
        </span>
        <span className="truncate">Connect to your agent in 1 click</span>
      </p>
      <div className="rounded-tile border border-line bg-surface/85 p-1.5 shadow-tile backdrop-blur-md">
        <div className="flex items-center gap-1">
          <div
            ref={tabsRef}
            role="tablist"
            aria-label="Connect the Kesai MCP server to"
            aria-describedby="hero-connect-label"
            className="mcp-tabs relative flex min-w-0 flex-1 items-center overflow-x-auto sm:gap-0.5"
            onKeyDown={(e) => tabKeys(e, HERO_CLIENTS, active, select)}
          >
            <span className="mcp-tabs-pill" aria-hidden="true" />
            {HERO_CLIENTS.map((id) => {
              const selected = id === active;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`hero-mcp-tab-${id}`}
                  data-tab={id}
                  aria-selected={selected}
                  aria-controls="hero-mcp-panel"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => select(id)}
                  className="mcp-tab relative z-[1] inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-1.5 text-xs min-[400px]:px-2 sm:gap-1.5 sm:px-2.5 font-medium text-fg-muted transition-colors duration-200 hover:text-fg"
                >
                  <ClientMark id={id} size={13} />
                  {clients[id].short}
                </button>
              );
            })}
          </div>
          <a
            href="#mcp"
            className="hidden h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-fg-subtle transition-colors hover:text-fg sm:inline-flex"
          >
            All clients
            <Icon name="arrowRight" size={12} />
          </a>
        </div>

        <div
          id="hero-mcp-panel"
          role="tabpanel"
          aria-labelledby={`hero-mcp-tab-${active}`}
          className="mt-1.5 flex min-h-11 items-center gap-2 rounded-item border border-line/70 bg-stage py-1.5 pr-1.5 pl-3"
        >
          {active === "cursor" && client.install ? (
            <>
              <span className="min-w-0 flex-1 truncate text-xs text-fg-muted">
                <span className="text-fg">One click</span> installs kesai, then Cursor opens the
                sign-in.
              </span>
              <a href={client.install.href} className={button("primary", "sm", "h-8 gap-1.5")}>
                <ClientMark id="cursor" size={13} />
                {client.install.label}
              </a>
            </>
          ) : (
            <>
              <span aria-hidden="true" className="shrink-0 font-mono text-xs text-fg-subtle">
                {client.lang === "shell" ? "$" : <ClientMark id="url" size={12} />}
              </span>
              <code
                key={active}
                className="mcp-line min-w-0 flex-1 truncate font-mono text-xs text-fg"
                title={client.code}
              >
                {display}
              </code>
              <button
                type="button"
                onClick={() => copy(active, client.code, client.toast)}
                className={button("secondary", "sm", "h-8 gap-1.5 px-3")}
                aria-label={`Copy ${client.name} ${client.lang === "url" ? "URL" : "command"}`}
              >
                <Icon
                  name={copied === active ? "check" : "copy"}
                  size={13}
                  className={cn(copied === active && "text-accent-ink")}
                />
                <span aria-live="polite">{copied === active ? "Copied" : "Copy"}</span>
              </button>
            </>
          )}
        </div>
      </div>
      <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 pl-1 text-xs text-fg-subtle">
        <Icon name="lock" size={12} className="text-accent-ink" />
        <span>Free OAuth sign-in opens on first use. No API key.</span>
        <a
          href="#mcp"
          className="text-fg-muted underline decoration-line underline-offset-4 transition-colors hover:text-fg"
        >
          Setup for every client
        </a>
      </p>
    </div>
  );
}
