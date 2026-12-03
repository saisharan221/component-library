// Works with your AI (#mcp). Two parts side by side:
//   1. Setup: every client at equal weight (Cursor, Claude Code, Claude Desktop, Codex, VS Code,
//      Windsurf / any, AGENTS.md, the bare endpoint), each with its exact snippet, a copy with
//      checkmark feedback and, where the client has one, a one-click install link.
//   2. A showcase of what the agent gets back: switchable example prompts that redraw the tool call
//      and a structured result (library, primitive, measured gzip KB, licence), with Copy prompt.
// Motion is CSS only (landing.css `mcp-*`), and switches off under prefers-reduced-motion.
import { badge, button, chip, cn, Icon } from "@cc/ui";
import { type CSSProperties, useState } from "react";
import { mcpClients, SETUP_CLIENTS } from "../../lib/mcp-clients.ts";
import { useReveal } from "../../lib/reveal.ts";
import { site } from "../../lib/site.ts";
import { ClientMark } from "./ClientMark.tsx";
import { tabKeys, useCopied } from "./mcp-ui.ts";
import { SplitText } from "./primitives.tsx";

const clients = mcpClients(site.MCP_URL);

type SetupClient = (typeof SETUP_CLIENTS)[number];

interface Row {
  library: string;
  component: string;
  primitive: string;
  kb: number;
  licence: string;
  pick?: boolean;
}

interface Example {
  id: string;
  label: string;
  prompt: string;
  tool: string;
  args: string;
  ms: number;
  summary: string;
  rows?: Row[];
  source?: { file: string; meta: string; tags: string[]; lines: string[] };
}

// Illustrative responses in the shape the tools return (the card says so); live numbers come from
// the catalog once a client is connected.
const EXAMPLES: Example[] = [
  {
    id: "date",
    label: "Date picker ≤ 25 KB",
    prompt:
      "Find a React date picker under 25 KB gzip with an OSI licence. Compare the options on Kesai and pick one.",
    tool: "search_components",
    args: '{ query: "date picker", maxSizeKb: 25, licenceClass: "osi" }',
    ms: 138,
    summary:
      "Ark UI is the lightest at 14.8 KB, MIT, with keyboard and screen-reader support built in.",
    rows: [
      {
        library: "Ark UI",
        component: "date-picker",
        primitive: "Ark UI",
        kb: 14.8,
        licence: "MIT",
        pick: true,
      },
      {
        library: "React Aria",
        component: "DatePicker",
        primitive: "React Aria",
        kb: 19.6,
        licence: "Apache-2.0",
      },
      {
        library: "Mantine",
        component: "DatePickerInput",
        primitive: "Mantine",
        kb: 22.4,
        licence: "MIT",
      },
      {
        library: "HeroUI",
        component: "date-picker",
        primitive: "React Aria",
        kb: 24.1,
        licence: "MIT",
      },
    ],
  },
  {
    id: "dialog",
    label: "Accessible dialog",
    prompt:
      "Compare accessible dialog components across libraries on Kesai: gzip size, headless primitive and licence.",
    tool: "compare_components",
    args: '{ type: "dialog", limit: 4 }',
    ms: 96,
    summary:
      "All four trap and restore focus. shadcn/ui is smallest at 4.1 KB, on Radix primitives.",
    rows: [
      {
        library: "shadcn/ui",
        component: "dialog",
        primitive: "Radix",
        kb: 4.1,
        licence: "MIT",
        pick: true,
      },
      { library: "Park UI", component: "dialog", primitive: "Ark UI", kb: 5.3, licence: "MIT" },
      {
        library: "Headless UI",
        component: "Dialog",
        primitive: "Headless UI",
        kb: 6.2,
        licence: "MIT",
      },
      {
        library: "React Aria",
        component: "Modal",
        primitive: "React Aria",
        kb: 9.8,
        licence: "Apache-2.0",
      },
    ],
  },
  {
    id: "source",
    label: "Copy credited TSX",
    prompt:
      "Get shadcn/ui's dialog from Kesai with its credit header and add it to components/ui/dialog.tsx.",
    tool: "get_component_source",
    args: '{ id: "shadcn/dialog", format: "bundled" }',
    ms: 112,
    summary: "Wrote components/ui/dialog.tsx with the MIT credit header intact.",
    source: {
      file: "components/ui/dialog.tsx",
      meta: "1 file, 4.1 KB gzip",
      tags: ["Radix", "MIT", "Credit header"],
      lines: [
        "/**",
        " * Dialog, from shadcn/ui (MIT)",
        " * Credited via kesai.dev",
        " */",
        '"use client";',
        'import * as DialogPrimitive from "@radix-ui/react-dialog";',
        "",
        "export const Dialog = DialogPrimitive.Root;",
        "export const DialogTrigger = DialogPrimitive.Trigger;",
      ],
    },
  },
];

export function ForAi() {
  const ref = useReveal<HTMLElement>();
  const [client, setClient] = useState<SetupClient>("cursor");
  const [exampleId, setExampleId] = useState(EXAMPLES[0]?.id ?? "date");
  const { copied, copy, reset } = useCopied();

  const active = clients[client];
  const example = EXAMPLES.find((e) => e.id === exampleId) ?? EXAMPLES[0];
  const selectClient = (id: SetupClient) => {
    setClient(id);
    reset();
  };
  const exampleIds = EXAMPLES.map((e) => e.id);

  return (
    <section
      id="mcp"
      ref={ref}
      className="frame scroll-mt-24 py-16 md:py-24"
      aria-labelledby="ai-title"
    >
      <header className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:items-end lg:gap-16">
        <SplitText
          id="ai-title"
          className="section-title max-w-[15ch]"
          lines={["Bring Kesai into", "any AI client."]}
        />
        <p
          className="max-w-lg text-lg leading-relaxed text-fg-muted"
          data-reveal=""
          data-reveal-delay="0.15"
        >
          Your coding agent checks measured gzip sizes, headless primitives, licences and credited
          source before it installs a thing. Sign-in is free and opens on first use; there's no API
          key.
        </p>
      </header>

      <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-8">
        {/* Setup: every client at equal weight, then its exact snippet in one frame. */}
        <div className="min-w-0" data-reveal="">
          <div
            role="tablist"
            aria-label="Choose your AI client"
            className="flex flex-wrap gap-2"
            onKeyDown={(e) => tabKeys(e, SETUP_CLIENTS, client, selectClient)}
          >
            {SETUP_CLIENTS.map((id) => {
              const selected = id === client;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`mcp-tab-${id}`}
                  data-tab={id}
                  aria-selected={selected}
                  aria-controls="mcp-panel"
                  tabIndex={selected ? 0 : -1}
                  title={clients[id].kind}
                  onClick={() => selectClient(id)}
                  className={chip(selected)}
                >
                  <ClientMark id={id} size={14} />
                  {clients[id].name}
                </button>
              );
            })}
          </div>

          <div
            id="mcp-panel"
            role="tabpanel"
            aria-labelledby={`mcp-tab-${client}`}
            className="mt-5 overflow-hidden rounded-card bg-surface shadow-tile"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 pr-2.5 pl-4">
              <span className="min-w-0 truncate font-mono text-2xs text-fg-subtle">
                {active.where}
              </span>
              <div className="flex items-center gap-1.5">
                {active.install && (
                  <a href={active.install.href} className={button("primary", "sm", "gap-1.5")}>
                    <ClientMark id={client} size={13} />
                    {active.install.label}
                  </a>
                )}
                <button
                  type="button"
                  className={button(active.install ? "secondary" : "primary", "sm", "gap-1.5")}
                  onClick={() => copy(`client:${client}`, active.code, active.toast)}
                  aria-label={`Copy ${active.name} setup`}
                >
                  <Icon name={copied === `client:${client}` ? "check" : "copy"} size={13} />
                  <span aria-live="polite">
                    {copied === `client:${client}` ? "Copied" : "Copy"}
                  </span>
                </button>
              </div>
            </div>
            <pre
              key={client}
              className="mcp-swap min-h-[8.5rem] overflow-x-auto bg-stage px-4 py-4 font-mono text-xs leading-relaxed text-fg"
            >
              <code>
                {active.lang === "shell" && <span className="text-fg-subtle select-none">$ </span>}
                {active.code}
              </code>
            </pre>
            <p className="px-4 py-3 text-xs leading-relaxed text-fg-muted">{active.hint}</p>
          </div>

          <nav
            aria-label="MCP documentation"
            className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-meta"
          >
            {[
              { href: "/auth.md", label: "Auth guide" },
              { href: "/llms.txt", label: "llms.txt" },
              { href: "/.well-known/mcp/server-card.json", label: "Server card" },
            ].map((l) => (
              <a
                key={l.href}
                href={l.href}
                className="group inline-flex items-center gap-1 text-fg-muted transition-colors hover:text-fg"
              >
                {l.label}
                <Icon
                  name="arrowUpRight"
                  size={13}
                  className="text-fg-subtle transition-transform duration-200 group-hover:-translate-y-px group-hover:translate-x-px"
                />
              </a>
            ))}
          </nav>
        </div>

        {/* Showcase: what the agent gets back, in one frame. */}
        {example && (
          <div
            className="ai-show flex min-w-0 flex-col overflow-hidden rounded-card bg-surface shadow-lift"
            data-reveal=""
            data-reveal-delay="0.1"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-5">
              <span className="text-meta font-medium text-fg">What your agent gets back</span>
              <div
                role="tablist"
                aria-label="Example prompts"
                className="flex max-w-full gap-1.5 overflow-x-auto [scrollbar-width:none]"
                onKeyDown={(e) => tabKeys(e, exampleIds, exampleId, setExampleId)}
              >
                {EXAMPLES.map((ex) => {
                  const selected = ex.id === exampleId;
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      role="tab"
                      id={`mcp-ex-${ex.id}`}
                      data-tab={ex.id}
                      aria-selected={selected}
                      aria-controls="mcp-ex-panel"
                      tabIndex={selected ? 0 : -1}
                      onClick={() => setExampleId(ex.id)}
                      className={chip(selected, "h-8 px-3")}
                    >
                      {ex.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              key={example.id}
              id="mcp-ex-panel"
              role="tabpanel"
              aria-labelledby={`mcp-ex-${example.id}`}
              className="mcp-swap flex flex-1 flex-col gap-4 p-4 sm:p-5"
            >
              <p className="ml-auto max-w-[85%] rounded-item rounded-br-sm bg-surface-3 px-3.5 py-2.5 text-meta leading-relaxed text-fg">
                {example.prompt}
              </p>

              <div className="rounded-item bg-stage px-3.5 py-2.5 font-mono text-xs">
                <div className="flex items-center gap-3">
                  <span className="text-accent-ink">kesai</span>
                  <span className="min-w-0 truncate text-fg">{example.tool}</span>
                  <span className="ml-auto shrink-0 text-2xs text-fg-subtle tabular-nums">
                    {example.ms} ms
                  </span>
                </div>
                <p className="mt-1.5 break-words text-fg-muted">{example.args}</p>
              </div>

              {example.rows && <ResultTable rows={example.rows} />}
              {example.source && <SourcePreview source={example.source} />}

              <p className="text-meta leading-relaxed text-fg">{example.summary}</p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-4 sm:px-5">
              <span className="text-2xs text-fg-subtle">
                Illustrative response. Live data once connected.
              </span>
              <button
                type="button"
                className={button("secondary", "sm", "gap-1.5")}
                onClick={() =>
                  copy(`prompt:${example.id}`, example.prompt, "Example prompt copied")
                }
              >
                <Icon name={copied === `prompt:${example.id}` ? "check" : "copy"} size={13} />
                <span aria-live="polite">
                  {copied === `prompt:${example.id}` ? "Copied" : "Copy prompt"}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function ResultTable({ rows }: { rows: Row[] }) {
  return (
    <div className="overflow-hidden rounded-item bg-stage">
      <table className="w-full text-left text-meta">
        <thead className="text-2xs text-fg-subtle">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              Library
            </th>
            <th scope="col" className="hidden px-3 py-2 font-medium sm:table-cell">
              Primitive
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              gzip
            </th>
            <th scope="col" className="py-2 pr-3 pl-1 text-right font-medium">
              Licence
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={r.library}
              className={cn("ai-row border-t border-line/60", r.pick && "bg-accent-soft")}
              style={{ "--i": i } as CSSProperties}
            >
              <td className="px-3 py-2.5 align-top">
                <span className="flex items-center gap-1.5">
                  <span className="truncate font-medium text-fg">{r.library}</span>
                  {r.pick && (
                    <Icon
                      name="check"
                      size={13}
                      label="Pick"
                      className="shrink-0 text-accent-ink"
                    />
                  )}
                </span>
                <span className="block truncate font-mono text-2xs text-fg-subtle">
                  {r.component}
                </span>
                <span className="mt-1 block text-2xs text-fg-muted sm:hidden">{r.primitive}</span>
              </td>
              <td className="hidden px-3 py-2.5 align-top sm:table-cell">
                <span className="text-fg-muted">{r.primitive}</span>
              </td>
              <td className="px-3 py-2.5 text-right align-top whitespace-nowrap">
                <span className="text-fg tabular-nums">{r.kb.toFixed(1)}</span>
                <span className="text-fg-subtle"> KB</span>
              </td>
              <td className="py-2.5 pr-3 pl-1 text-right align-top">
                <span className={cn(badge, "font-mono whitespace-nowrap")}>{r.licence}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SourcePreview({ source }: { source: NonNullable<Example["source"]> }) {
  return (
    <div>
      <div className="overflow-hidden rounded-item bg-stage">
        <div className="flex items-center justify-between gap-3 px-3 pt-2.5 font-mono text-2xs text-fg-subtle">
          <span className="truncate">{source.file}</span>
          <span className="shrink-0 tabular-nums">{source.meta}</span>
        </div>
        <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed">
          <code>
            {source.lines.map((line, i) => (
              <span
                key={i}
                className={cn(
                  "ai-row block min-h-[1lh]",
                  /^\s*(\/\*\*|\*)/.test(line) ? "text-fg-subtle" : "text-fg",
                )}
                style={{ "--i": i } as CSSProperties}
              >
                {line}
              </span>
            ))}
          </code>
        </pre>
      </div>
      <p className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-2xs text-fg-muted">
        {source.tags.map((t) => (
          <span key={t} className="inline-flex items-center gap-1">
            <Icon name="check" size={11} className="text-accent-ink" />
            {t}
          </span>
        ))}
      </p>
    </div>
  );
}
