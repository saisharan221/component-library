// Works with your AI (#mcp). Three calm parts:
//   1. The flow, in three steps: pick a client → free OAuth sign-in opens on its own → ask.
//   2. Setup: every client at equal weight (Cursor, Claude Code, Claude Desktop, Codex, VS Code,
//      Windsurf / any, AGENTS.md, the bare endpoint), each with its exact snippet, a copy with
//      checkmark feedback and, where the client has one, a one-click install link.
//   3. A showcase of what the agent gets back: switchable example prompts that redraw the tool call
//      and a structured result (library, primitive, measured gzip KB, licence), with Copy prompt.
// Motion is CSS only (landing.css `mcp-*`), and switches off under prefers-reduced-motion.
import { badge, button, cn, Icon, segment, segmented } from "@cc/ui";
import { type CSSProperties, useState } from "react";
import { type McpClientId, mcpClients, SETUP_CLIENTS } from "../../lib/mcp-clients.ts";
import { useReveal } from "../../lib/reveal.ts";
import { site } from "../../lib/site.ts";
import { ClientMark } from "./ClientMark.tsx";
import { tabKeys, useCopied } from "./mcp-ui.ts";
import { SplitText } from "./primitives.tsx";

const clients = mcpClients(site.MCP_URL);

type SetupClient = (typeof SETUP_CLIENTS)[number];

const FLOW_MARKS: McpClientId[] = ["cursor", "claude-code", "codex", "vscode", "windsurf", "url"];

const STEPS = [
  {
    icon: "grid",
    title: "Pick your client",
    body: "One click in Cursor or VS Code, one line in a terminal, or a URL anywhere else.",
  },
  {
    icon: "lock",
    title: "Sign in, free",
    body: "Clerk OAuth opens in your browser on first use. No API key to paste or rotate.",
  },
  {
    icon: "sparkle",
    title: "Ask your agent",
    body: "It answers from measured sizes, primitives and licences, then pulls credited source.",
  },
] as const;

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
      meta: "1 file · 4.1 KB gzip",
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

const pill =
  "inline-flex items-center rounded-full border border-line bg-surface-2 px-2 py-0.5 text-2xs font-medium whitespace-nowrap text-fg-muted";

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
        <div className="min-w-0">
          <p
            className="mb-5 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-fg-muted"
            data-reveal="fade"
          >
            <Icon name="sparkle" size={13} className="text-accent-ink" />
            <span className="text-fg">Kesai MCP</span>
            <span aria-hidden="true" className="text-fg-subtle">
              ·
            </span>
            <span>Streamable HTTP</span>
            <span aria-hidden="true" className="text-fg-subtle">
              ·
            </span>
            <span>OAuth 2.1</span>
          </p>
          <SplitText
            id="ai-title"
            className="section-title max-w-[15ch]"
            lines={["Bring Kesai into", "any AI client."]}
          />
        </div>
        <p
          className="max-w-lg text-lg leading-relaxed text-fg-muted"
          data-reveal=""
          data-reveal-delay="0.15"
        >
          Your coding agent checks measured gzip sizes, headless primitives, licences and credited
          source before it installs a thing. Pick your client; the free sign-in takes care of
          itself.
        </p>
      </header>

      <ol className="mt-10 grid gap-2 sm:grid-cols-3" data-stagger="">
        {STEPS.map((step, i) => (
          <li
            key={step.title}
            className="ai-step relative flex gap-3.5 rounded-tile border border-line bg-surface p-4"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-item border border-line bg-bg text-accent-ink">
              <Icon name={step.icon} size={16} />
            </span>
            <div className="min-w-0">
              <p className="font-mono text-2xs text-fg-subtle tabular-nums">Step {i + 1}</p>
              <p className="mt-0.5 text-ui font-medium text-fg">{step.title}</p>
              <p className="mt-1 text-meta leading-relaxed text-fg-muted">{step.body}</p>
              {i === 0 && (
                <p className="mt-3 flex items-center gap-2 text-fg-subtle" aria-hidden="true">
                  {FLOW_MARKS.map((id) => (
                    <ClientMark key={id} id={id} size={14} />
                  ))}
                </p>
              )}
              {i === 1 && (
                <p className="mt-3 flex flex-wrap gap-1.5">
                  <span className={pill}>Clerk</span>
                  <span className={pill}>OAuth 2.1</span>
                  <span className={pill}>Dynamic registration</span>
                </p>
              )}
              {i === 2 && (
                <p className="mt-3 flex flex-wrap gap-1.5 font-mono">
                  <span className={pill}>search_components</span>
                  <span className={pill}>compare_components</span>
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
        {/* Setup: every client, equal weight. */}
        <div className="min-w-0" data-reveal="">
          <div className="rounded-card border border-line bg-surface p-2 shadow-tile">
            <div
              role="tablist"
              aria-label="Choose your AI client"
              className="grid grid-cols-2 gap-1 sm:grid-cols-4"
              onKeyDown={(e) => tabKeys(e, SETUP_CLIENTS, client, selectClient)}
            >
              {SETUP_CLIENTS.map((id) => {
                const c = clients[id];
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
                    onClick={() => selectClient(id)}
                    className={cn(
                      "ai-client flex min-w-0 items-center gap-2.5 rounded-item px-2.5 py-2.5 text-left transition-[background-color,box-shadow] duration-200 sm:flex-col sm:items-start sm:gap-3 sm:p-3",
                      selected
                        ? "bg-surface-2 shadow-[inset_0_0_0_1px_var(--line-strong)]"
                        : "hover:bg-surface-2/60",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-[10px] border transition-colors duration-200",
                        selected
                          ? "border-transparent bg-primary text-primary-fg"
                          : "border-line bg-bg text-fg-muted",
                      )}
                    >
                      <ClientMark id={id} size={15} />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-meta font-medium text-fg">{c.name}</span>
                      <span className="block truncate text-2xs text-fg-subtle">{c.kind}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div
              id="mcp-panel"
              role="tabpanel"
              aria-labelledby={`mcp-tab-${client}`}
              className="mt-2 overflow-hidden rounded-tile border border-line bg-stage"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 pr-2 pl-3.5">
                <span className="inline-flex min-w-0 items-center gap-1.5 font-mono text-2xs text-fg-subtle">
                  <Icon name={active.lang === "shell" ? "terminal" : "code"} size={12} />
                  <span className="truncate">{active.where}</span>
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
                className="mcp-swap min-h-[7.5rem] overflow-x-auto p-4 font-mono text-xs leading-relaxed text-fg"
              >
                <code>
                  {active.lang === "shell" && (
                    <span className="text-fg-subtle select-none">$ </span>
                  )}
                  {active.code}
                </code>
              </pre>
              <p className="flex items-start gap-2 border-t border-line px-3.5 py-3 text-xs leading-relaxed text-fg-muted">
                <Icon name="lock" size={13} className="mt-0.5 shrink-0 text-accent-ink" />
                <span>{active.hint}</span>
              </p>
            </div>
          </div>

          <nav
            aria-label="MCP documentation"
            className="mt-4 flex flex-wrap gap-x-5 gap-y-2 px-1 text-meta"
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

        {/* Showcase: what the agent gets back. */}
        {example && (
          <div
            className="ai-show flex min-w-0 flex-col overflow-hidden rounded-card border border-line bg-surface shadow-lift"
            data-reveal=""
            data-reveal-delay="0.1"
          >
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
              <span className="inline-flex min-w-0 items-center gap-2 text-meta font-medium text-fg">
                <span className="ai-live size-1.5 shrink-0 rounded-full bg-ok" aria-hidden="true" />
                kesai
                <span className="truncate font-normal text-fg-subtle">connected · OAuth</span>
              </span>
              <span className="hidden shrink-0 text-2xs text-fg-subtle sm:inline">
                What your agent gets back
              </span>
            </div>

            <div className="border-b border-line px-3 py-2.5">
              <div
                role="tablist"
                aria-label="Example prompts"
                className={cn(segmented, "mcp-tabs max-w-full overflow-x-auto")}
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
                      className={cn(segment(selected), "shrink-0 whitespace-nowrap")}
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
              <div className="flex items-start gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-2 text-2xs font-semibold text-fg-muted">
                  You
                </span>
                <p className="min-w-0 rounded-item rounded-tl-sm bg-surface-2 px-3.5 py-2.5 text-meta leading-relaxed text-fg">
                  {example.prompt}
                </p>
              </div>

              <div className="rounded-item border border-line bg-stage px-3.5 py-2.5 font-mono text-xs">
                <div className="flex items-center gap-2">
                  <ClientMark id="url" size={12} className="shrink-0 text-accent-ink" />
                  <span className="text-accent-ink">kesai</span>
                  <span className="text-fg-subtle">·</span>
                  <span className="min-w-0 truncate text-fg">{example.tool}</span>
                  <span className="ml-auto shrink-0 text-2xs text-fg-subtle tabular-nums">
                    {example.ms} ms
                  </span>
                </div>
                <p className="mt-1.5 break-words text-fg-muted">{example.args}</p>
              </div>

              {example.rows && <ResultTable rows={example.rows} />}
              {example.source && <SourcePreview source={example.source} />}

              <p className="flex items-start gap-2 text-meta leading-relaxed text-fg-muted">
                <Icon name="sparkle" size={14} className="mt-0.5 shrink-0 text-accent-ink" />
                <span>{example.summary}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
              <span className="text-2xs text-fg-subtle">
                Illustrative response. Live data once connected.
              </span>
              <button
                type="button"
                className={button("primary", "sm", "gap-1.5")}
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
  const max = Math.max(...rows.map((r) => r.kb));
  return (
    <div className="overflow-hidden rounded-item border border-line">
      <table className="w-full text-left text-meta">
        <thead className="bg-surface-2/60 text-2xs text-fg-subtle">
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
              className={cn("ai-row border-t border-line", r.pick && "bg-accent-soft")}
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
                <span className={cn(pill, "mt-1.5 sm:hidden")}>{r.primitive}</span>
              </td>
              <td className="hidden px-3 py-2.5 align-top sm:table-cell">
                <span className={pill}>{r.primitive}</span>
              </td>
              <td className="px-3 py-2.5 text-right align-top whitespace-nowrap">
                <span className="text-fg tabular-nums">{r.kb.toFixed(1)}</span>
                <span className="text-fg-subtle"> KB</span>
                <span className="mt-1.5 ml-auto block h-0.5 w-12 overflow-hidden rounded-full bg-surface-3">
                  <span
                    className="ai-bar block h-full rounded-full bg-accent"
                    style={{ width: `${(r.kb / max) * 100}%` }}
                  />
                </span>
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
      <div className="overflow-hidden rounded-item border border-line bg-stage">
        <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-2 font-mono text-2xs text-fg-subtle">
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
      <p className="mt-2.5 flex flex-wrap gap-1.5">
        {source.tags.map((t) => (
          <span key={t} className={pill}>
            {t === "Credit header" && (
              <Icon name="check" size={11} className="mr-1 text-accent-ink" />
            )}
            {t}
          </span>
        ))}
      </p>
    </div>
  );
}
