// How it works: the loop the agent runs, as a step list that drives one panel (the pattern of
// Linear's and Vercel's feature tabs). Each panel shows what the step actually produces for the
// dashboard brief: the playbook guide and references are live data, the check output is the real
// result of the benchmark builds. Tabs, so arrow keys move between steps; the order is real.
import { PATTERN_GUIDES, WORKFLOW } from "@cc/core/design-playbook";
import { cn } from "@cc/ui";
import { type ReactNode, useState } from "react";
import { BENCH } from "../../content/design-bench.ts";
import type { DesignReference } from "../../lib/sites.server.ts";
import { tabKeys } from "../landing/mcp-ui.ts";
import { RefMark, Shot, specLines } from "./refs.tsx";

type StepId = "brief" | "references" | "specs" | "components" | "check" | "fix";

const STEPS: { id: StepId; label: string; note: string }[] = [
  { id: "brief", label: "Brief", note: "Who it's for and the one job" },
  { id: "references", label: "References", note: "Shipped screens for the pattern" },
  { id: "specs", label: "Specs", note: "Values measured from a reference" },
  { id: "components", label: "Components", note: "Matched, installable, credited" },
  { id: "check", label: "Check", note: "The rendered page, measured" },
  { id: "fix", label: "Fix", note: "Re-check until nothing fails" },
];

// Keep the step order the playbook itself uses.
const ORDER = WORKFLOW.map((s) => s.id);
const IDS = STEPS.map((s) => s.id).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));

export function Workflow({ refs }: { refs: DesignReference[] }) {
  const [step, setStep] = useState<StepId>("references");
  const current = STEPS.find((s) => s.id === step) ?? STEPS[0];

  return (
    <section className="frame py-20 md:py-28" aria-labelledby="workflow-title">
      <h2 id="workflow-title" className="section-title max-w-[16ch] text-fg">
        How it works
      </h2>

      <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10">
        <div
          role="tablist"
          aria-label="Workflow step"
          aria-orientation="vertical"
          className="-mx-1 flex gap-1 overflow-x-auto p-1 [scrollbar-width:none] lg:mx-0 lg:flex-col lg:overflow-visible lg:p-0"
          onKeyDown={(e) => tabKeys(e, IDS, step, setStep)}
        >
          {IDS.map((id) => {
            const s = STEPS.find((x) => x.id === id);
            if (!s) return null;
            const selected = id === step;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={`step-tab-${id}`}
                data-tab={id}
                aria-selected={selected}
                aria-controls="step-panel"
                tabIndex={selected ? 0 : -1}
                onClick={() => setStep(id)}
                className={cn(
                  "min-h-11 shrink-0 rounded-item px-4 text-left text-base font-medium transition-colors duration-150",
                  selected
                    ? "bg-surface-2 text-fg"
                    : "text-fg-muted hover:bg-surface hover:text-fg",
                )}
              >
                {s.label}
              </button>
            );
          })}
        </div>

        <div
          id="step-panel"
          role="tabpanel"
          aria-labelledby={`step-tab-${current?.id}`}
          className="min-h-[26rem] min-w-0 rounded-card bg-surface p-5 shadow-tile sm:p-8"
        >
          <p className="mb-6 text-lg text-fg">{current?.note}</p>
          <StepPanel step={step} refs={refs} />
        </div>
      </div>
    </section>
  );
}

function StepPanel({ step, refs }: { step: StepId; refs: DesignReference[] }) {
  const guide = PATTERN_GUIDES.dashboard;
  const main = refs[0];
  const before = BENCH[0]?.checks.baseline;
  const after = BENCH[0]?.checks["playbook-refs"];

  switch (step) {
    case "brief":
      return (
        <>
          <Call>get_design_playbook({`{ pattern: "dashboard" }`})</Call>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-fg">{guide.job}</p>
          <p className="mt-4 text-base text-fg-muted">Watch for</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {guide.avoid.map((id) => (
              <li key={id}>
                <code className="rounded-mini bg-stage px-2 py-1 font-mono text-meta text-fg">
                  {id}
                </code>
              </li>
            ))}
          </ul>
        </>
      );
    case "references":
      return (
        <>
          <Call>
            find_references(
            {`{ pattern: "dashboard", mode: "${guide.refs.mode}", density: "${guide.refs.density}" }`}
            )
          </Call>
          {refs.length > 0 ? (
            <ul className="mt-6 grid grid-cols-3 gap-3 sm:gap-4">
              {refs.map((r) => (
                <li key={r.id} className="min-w-0">
                  <Shot r={r} className="rounded-item" />
                  <span className="mt-2 flex items-center gap-2 text-meta text-fg sm:text-base">
                    <RefMark site={r.site} />
                    <span className="truncate">{r.site.name}</span>
                  </span>
                  {r.why[0] && (
                    <span className="mt-1 line-clamp-3 hidden text-meta leading-relaxed text-fg-muted sm:block">
                      {r.why[0]}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 text-base text-fg-muted">
              References appear here once the site teardowns are published.
            </p>
          )}
        </>
      );
    case "specs":
      return main?.specs ? (
        <>
          <p className="text-base text-fg-muted">Measured on {main.site.name}</p>
          <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-4">
            {specLines(main.specs).map(([k, v]) => (
              <div key={k}>
                <dt className="text-meta text-fg-muted">{k}</dt>
                <dd className="mt-1 text-2xl font-medium tracking-[-0.02em] text-fg tabular-nums">
                  {v}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-8 max-w-xl text-base leading-relaxed text-fg-muted">
            The agent commits values like these with a reason each. check_design flags the page when
            it drifts from them.
          </p>
        </>
      ) : (
        <p className="text-base text-fg-muted">The main reference's type, spacing and radius.</p>
      );
    case "components":
      return (
        <>
          <Call>compare_components({`{ type: "data-table" }`})</Call>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-fg">
            Gzip size, headless primitive and licence for each library's version, then the source
            with its credit header.
          </p>
        </>
      );
    case "check":
      return (
        <>
          <Out>
            {`FIX: ${before?.fail ?? 0} fail, ${before?.warn ?? 0} warn
✗ accent-stripe   1 accent stripe ("Worth acting on: Priya holds 15 tick…")
✗ type-scale      9 sizes (11/12/12.5/13/13.5/14/15/19/40px)
✗ min-text-size   body text 12px
✗ contrast        27 of 119 text nodes below 4.5:1`}
          </Out>
          <p className="mt-4 text-base text-fg-muted">The prompt-only dashboard, checked.</p>
        </>
      );
    case "fix":
      return (
        <>
          <Out>{`PASS: ${after?.fail ?? 0} fail, ${after?.warn ?? 0} warn`}</Out>
          <p className="mt-4 text-base text-fg-muted">
            The build with the playbook and references, checked the same way.
          </p>
        </>
      );
  }
}

function Call({ children }: { children: ReactNode }) {
  return (
    <code className="block rounded-item bg-stage px-4 py-3 font-mono text-meta break-words whitespace-pre-wrap text-fg">
      {children}
    </code>
  );
}

function Out({ children }: { children: string }) {
  return (
    <pre className="rounded-item bg-stage px-4 py-3 font-mono text-meta leading-relaxed break-words whitespace-pre-wrap text-fg">
      <code>{children}</code>
    </pre>
  );
}
