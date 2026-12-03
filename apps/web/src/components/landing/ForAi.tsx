// Works with your AI (#mcp). Two parts side by side:
//   1. Setup: every client at equal weight (Cursor, Claude Code, Claude Desktop, Codex, VS Code,
//      Windsurf / any, AGENTS.md, the bare endpoint), each with its exact snippet, a copy with
//      checkmark feedback and, where the client has one, a one-click install link.
//   2. A showcase of what the agent gets back: switchable example prompts that redraw the tool call
//      and a structured result (library, primitive, measured gzip KB, licence), with Copy prompt.
// Motion is CSS only (landing.css `mcp-*`), and switches off under prefers-reduced-motion.
import { badge, button, chip, cn, Icon } from "@cc/ui";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { mcpClients, SETUP_CLIENTS } from "../../lib/mcp-clients.ts";
import { useReveal } from "../../lib/reveal.ts";
import { site } from "../../lib/site.ts";
import { ClientMark } from "./ClientMark.tsx";
import { tabKeys, useCopied } from "./mcp-ui.ts";
import { SplitText } from "./primitives.tsx";
import type { ExplorerGroup, ExplorerPick } from "./types.ts";

const clients = mcpClients(site.MCP_URL);

/** Seconds each example stays on while they play on their own (the answer plays out in ~1.6s). */
const EXAMPLE_STEP = 7;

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
  /** Real previews the agent found, shown as a visual answer; the first is the pick. */
  picks?: ExplorerPick[];
}

/** Prompts people actually ask: "make it not look like everyone else's". Each one is answered with
 *  real previews from the catalog (the explorer's picks for that type), first match wins. */
const VISUAL_ASKS: {
  type: string;
  label: string;
  prompt: string;
  args: string;
  ms: number;
  summary: (pick: ExplorerPick) => string;
  skipLib?: string;
}[] = [
  {
    type: "date-picker",
    label: "Not stock shadcn",
    prompt:
      "Find a date picker that doesn't look like default shadcn. Show me a few, then install the one I pick.",
    args: '{ type: "date-picker", exclude: ["shadcn"] }',
    ms: 131,
    skipLib: "shadcn",
    summary: (p) =>
      `Four date pickers from different libraries, none of them stock. Installed ${p.library}'s with its exact command.`,
  },
  {
    type: "pricing",
    label: "Pricing, five libraries",
    prompt:
      "Show me pricing sections from different libraries side by side, then add the best one.",
    args: '{ type: "pricing", limit: 4 }',
    ms: 118,
    summary: (p) =>
      `Compared four live. Added ${p.library}'s ${p.title.toLowerCase()} to the page.`,
  },
  {
    type: "dialog",
    label: "A dialog with taste",
    prompt:
      "I want a dialog that feels premium, not the default. Compare a few and add the best one.",
    args: '{ type: "dialog", limit: 4 }',
    ms: 96,
    summary: (p) =>
      `Four dialogs from different libraries, live. Added ${p.library}'s with its exact install command.`,
  },
  {
    type: "data-table",
    label: "A better data table",
    prompt: "Our data table looks like every admin template. Show me better ones and add the best.",
    args: '{ type: "data-table", limit: 4 }',
    ms: 124,
    summary: (p) =>
      `Four data tables from different libraries, live. Added ${p.library}'s with its exact install command.`,
  },
];

/** Up to three visual examples, from whatever types the catalog actually has previews for. */
function visualExamples(groups: readonly ExplorerGroup[]): Example[] {
  const byType = new Map(groups.flatMap((g) => g.items).map((t) => [t.type, t]));
  const out: Example[] = [];
  for (const ask of VISUAL_ASKS) {
    const t = byType.get(ask.type);
    const picks = (t?.picks ?? [])
      .filter((p) => !ask.skipLib || !p.id.startsWith(`${ask.skipLib}/`))
      .slice(0, 4);
    if (picks.length < 3 || !picks[0]) continue;
    out.push({
      id: ask.type,
      label: ask.label,
      prompt: ask.prompt,
      tool: "compare_components",
      args: ask.args,
      ms: ask.ms,
      summary: ask.summary(picks[0]),
      picks,
    });
    if (out.length === 3) break;
  }
  return out;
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

export function ForAi({ groups = [] }: { groups?: readonly ExplorerGroup[] }) {
  const ref = useReveal<HTMLElement>();
  const [client, setClient] = useState<SetupClient>("cursor");
  // Stable across renders, so the example timer isn't reset by unrelated state changes.
  const examples = useMemo(() => {
    const visual = visualExamples(groups);
    return visual.length >= 2 ? visual : EXAMPLES;
  }, [groups]);
  const [chosen, setExampleId] = useState<string | null>(null);
  const exampleId =
    chosen && examples.some((e) => e.id === chosen) ? chosen : (examples[0]?.id ?? "");
  const { copied, copy, reset } = useCopied();

  const active = clients[client];
  const example = examples.find((e) => e.id === exampleId) ?? examples[0];
  const selectClient = (id: SetupClient) => {
    setClient(id);
    reset();
  };
  const exampleIds = examples.map((e) => e.id);
  // The answer plays once it is on screen (not while it sits below the fold), then on every switch.
  const showRef = useRef<HTMLDivElement>(null);
  const [played, setPlayed] = useState(false);
  const [inView, setInView] = useState(false);
  // Examples play in turn while the card is on screen; picking one hands control to the reader.
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    const el = showRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        const on = Boolean(e?.isIntersecting);
        setInView(on);
        if (on) setPlayed(true);
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setAuto(false);
    return () => io.disconnect();
  }, []);
  const running = auto && inView && examples.length > 1;
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => {
      const i = examples.findIndex((e) => e.id === exampleId);
      setExampleId(examples[(i + 1) % examples.length]?.id ?? null);
    }, EXAMPLE_STEP * 1000);
    return () => window.clearTimeout(timer);
  }, [running, exampleId, examples]);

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
          className="section-title max-w-[22ch]"
          lines={["Stop your agent shipping", "the same UI as everyone."]}
        />
        <p
          className="max-w-lg text-lg leading-relaxed text-fg-muted"
          data-reveal=""
          data-reveal-delay="0.15"
        >
          Kesai shows your coding agent the real components from 600+ libraries, live and side by
          side. It picks one with taste, installs the exact thing instead of guessing, and keeps the
          credit. Free sign-in on first use, no API key.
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
                  className={chip(
                    selected,
                    selected ? undefined : "bg-surface-2 text-fg hover:bg-surface-3",
                  )}
                >
                  <ClientMark id={id} size={18} className="-ml-1.5 rounded-[5px]" />
                  {clients[id].name}
                </button>
              );
            })}
          </div>

          <div
            id="mcp-panel"
            role="tabpanel"
            aria-labelledby={`mcp-tab-${client}`}
            className="mt-5 overflow-hidden rounded-card bg-surface-2 shadow-[0_0_0_1px_var(--line),var(--shadow-tile)]"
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
              className="mcp-swap overflow-x-auto bg-stage px-4 py-4 font-mono text-xs leading-relaxed text-fg"
            >
              <code>
                {active.lang === "shell" && <span className="text-fg-subtle select-none">$ </span>}
                {active.code}
              </code>
            </pre>
            <p className="px-4 py-3 text-meta leading-relaxed text-fg-muted">{active.hint}</p>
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

        {/* Showcase: one card standing on a blue-hour photo. It plays out like a real agent run:
            the prompt, a moment of searching, then the answer and the evidence, in that order. */}
        {example && (
          <div
            ref={showRef}
            className="ai-play relative isolate overflow-hidden rounded-stage p-4 pt-10 shadow-lift sm:p-8 sm:pt-16 lg:p-10 lg:pt-20"
            data-play={played ? "" : undefined}
            data-reveal=""
            data-reveal-delay="0.1"
          >
            <img
              src="/media/lake.webp"
              alt=""
              loading="lazy"
              decoding="async"
              width={1600}
              height={900}
              className="absolute inset-0 -z-10 size-full object-cover"
            />
            <div className="ai-card theme-dark flex min-w-0 flex-col rounded-card">
              <div className="px-4 pt-4 sm:px-5 sm:pt-5">
                <p className="text-meta text-fg-subtle">Try asking</p>
                <div
                  role="tablist"
                  aria-label="Example prompts"
                  className="-mx-1 mt-2 flex max-w-full gap-1.5 overflow-x-auto p-1 [scrollbar-width:none]"
                  onKeyDown={(e) => tabKeys(e, exampleIds, exampleId, setExampleId)}
                >
                  {examples.map((ex) => {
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
                        onClick={() => {
                          setAuto(false);
                          setExampleId(ex.id);
                        }}
                        // While the examples play on their own, the active chip fills over the
                        // time it stays on, like a timer; once someone picks, it's a plain chip.
                        data-run={selected && running ? "" : undefined}
                        style={{ "--ex-step": `${EXAMPLE_STEP}s` } as CSSProperties}
                        className={
                          selected && running
                            ? "ex-run relative isolate inline-flex h-8 shrink-0 items-center overflow-hidden rounded-full bg-surface-3 px-3 text-meta font-medium text-fg"
                            : chip(selected, "h-8 px-3")
                        }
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
                <p
                  className="ai-seq ml-auto max-w-[85%] rounded-item rounded-br-sm bg-surface-3 px-3.5 py-2.5 text-meta leading-relaxed text-fg"
                  style={{ "--d": "0s" } as CSSProperties}
                >
                  {example.prompt}
                </p>

                <div className="ai-status grid font-mono text-2xs text-fg-subtle">
                  <span className="ai-think col-start-1 row-start-1">Searching Kesai…</span>
                  <span
                    className="ai-seq col-start-1 row-start-1 flex items-center gap-2"
                    style={{ "--d": "0.95s" } as CSSProperties}
                  >
                    <Icon name="check" size={12} className="text-accent-ink" />
                    <span>
                      Called <span className="text-fg-muted">{example.tool}</span> in {example.ms}{" "}
                      ms
                    </span>
                  </span>
                </div>

                <p
                  className="ai-seq text-ui leading-relaxed text-fg"
                  style={{ "--d": "1.1s" } as CSSProperties}
                >
                  {example.summary}
                </p>

                {example.picks && <PickGrid picks={example.picks} />}
                {example.rows && <ResultChart rows={example.rows} />}
                {example.source && <SourcePreview source={example.source} />}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** The agent's answer as the components themselves: real previews from different libraries, the
 *  pick ringed in the accent. Each card opens its component page. */
function PickGrid({ picks }: { picks: ExplorerPick[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2.5" aria-label="Components found">
      {picks.map((p, i) => (
        <li
          key={p.id}
          className="ai-seq min-w-0"
          style={{ "--d": `${1.25 + i * 0.08}s` } as CSSProperties}
        >
          <a
            href={p.href}
            className={cn(
              "group/pick block overflow-hidden rounded-item transition-transform duration-200 ease-out active:scale-[0.98]",
              i === 0 ? "shadow-[0_0_0_2px_var(--accent)]" : "shadow-[0_0_0_1px_oklch(1_0_0_/_8%)]",
            )}
          >
            <span className="relative block aspect-[16/10]" style={{ background: p.toneLight }}>
              <img
                src={p.cardLight}
                alt=""
                loading="lazy"
                decoding="async"
                className="absolute inset-0 size-full object-cover object-top transition-transform duration-500 ease-out group-hover/pick:scale-[1.03]"
              />
            </span>
            <span className="flex items-center justify-between gap-2 bg-stage px-2.5 py-2">
              <span className="truncate text-2xs font-medium text-fg">{p.library}</span>
              {i === 0 && (
                <span className="shrink-0 rounded-full bg-accent px-1.5 text-2xs leading-4 font-medium text-accent-fg">
                  Pick
                </span>
              )}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The agent's evidence as a ranked size chart: one row per library, a bar for gzip size (shorter is
 *  lighter), the licence at the end, and the pick highlighted. Readable at a glance. */
function ResultChart({ rows }: { rows: Row[] }) {
  const max = Math.max(...rows.map((r) => r.kb));
  return (
    <ol className="flex flex-col gap-1.5" aria-label="Results by gzip size">
      {rows.map((r, i) => (
        <li
          key={r.library}
          className={cn(
            "ai-row ai-seq grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-item px-3 py-2.5 sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto]",
            r.pick ? "bg-accent-soft" : "bg-stage",
          )}
          style={{ "--i": i, "--d": `${1.25 + i * 0.07}s` } as CSSProperties}
        >
          <span className="col-start-1 row-start-1 min-w-0">
            <span className="flex items-center gap-1.5 truncate text-meta font-medium text-fg">
              {r.library}
              {r.pick && (
                <span className="rounded-full bg-accent px-1.5 text-2xs leading-4 font-medium text-accent-fg">
                  Pick
                </span>
              )}
            </span>
            <span className="block truncate text-2xs text-fg-subtle">
              {/* The headless base, unless it is the library itself; then the component name. */}
              {r.primitive === r.library ? r.component : `on ${r.primitive}`}
            </span>
          </span>
          <span className="col-span-2 row-start-2 flex min-w-0 items-center gap-3 sm:col-span-1 sm:col-start-2 sm:row-start-1">
            <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-3">
              <span
                className={cn(
                  "ai-bar block h-full rounded-full",
                  r.pick ? "bg-accent" : "bg-fg-subtle",
                )}
                style={{ width: `${Math.max(8, (r.kb / max) * 100)}%` }}
              />
            </span>
            <span className="w-16 shrink-0 text-right text-meta text-fg tabular-nums">
              {r.kb.toFixed(1)}
              <span className="text-fg-subtle"> KB</span>
            </span>
          </span>
          <span
            className={cn(
              badge,
              "col-start-2 row-start-1 justify-self-end font-mono sm:col-start-3",
            )}
          >
            {r.licence}
          </span>
        </li>
      ))}
    </ol>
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
