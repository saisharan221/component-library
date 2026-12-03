// How it works, shown as what the agent actually does for the dashboard brief: each step's name
// from the playbook, the call it makes and what comes back. The playbook guide and the references
// are live data (the same records agents get); the check output is the real result of the
// benchmark builds. A list, not a stepper: the order is real, so it is an <ol>, without numbers.
import { PATTERN_GUIDES, WORKFLOW } from "@cc/core/design-playbook";
import type { ReactNode } from "react";
import { BENCH } from "../../content/design-bench.ts";
import type { DesignReference } from "../../lib/sites.server.ts";
import { RefMark, Shot, specLines } from "./refs.tsx";

const step = (id: string) => WORKFLOW.find((s) => s.id === id)?.title ?? id;

export function Workflow({ refs }: { refs: DesignReference[] }) {
  const guide = PATTERN_GUIDES.dashboard;
  const main = refs[0];
  const before = BENCH[0]?.checks.baseline;
  const after = BENCH[0]?.checks["playbook-refs"];

  return (
    <section className="frame py-16 md:py-24" aria-labelledby="workflow-title">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end lg:gap-16">
        <h2 id="workflow-title" className="section-title max-w-[16ch] text-fg">
          What your agent does with it
        </h2>
        <p className="max-w-xl text-lg leading-relaxed text-fg-muted">
          On connect, the agent is told to open the playbook before any UI work. From there it
          follows the same loop for every screen: the dashboard brief, as it ran.
        </p>
      </div>

      <ol className="mt-12 overflow-hidden rounded-card bg-surface shadow-tile">
        <Row title={step("brief")} note="Who it's for, the one job, and the dials, from the brief.">
          <Call>get_design_playbook({`{ pattern: "dashboard" }`})</Call>
          <p className="mt-3 text-base text-fg">{guide.job}</p>
          <p className="mt-2 text-meta text-fg-muted">
            Watch for:{" "}
            {guide.avoid.map((id, i) => (
              <span key={id}>
                {i > 0 && ", "}
                <code className="font-mono text-meta text-fg">{id}</code>
              </span>
            ))}
          </p>
        </Row>

        <Row
          title={step("references")}
          note="Shipped screens for the same pattern, picked to differ. It studies how they work."
        >
          <Call>
            find_references(
            {`{ pattern: "dashboard", mode: "${guide.refs.mode}", density: "${guide.refs.density}" }`}
            )
          </Call>
          {refs.length > 0 ? (
            <ul className="mt-4 grid grid-cols-3 gap-3 sm:gap-4">
              {refs.map((r) => (
                <li key={r.id} className="min-w-0">
                  <Shot r={r} className="rounded-item" />
                  <span className="mt-2 flex items-center gap-2 text-meta text-fg">
                    <RefMark site={r.site} />
                    <span className="truncate">{r.site.name}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-meta text-fg-muted">
              References appear here once the site teardowns are published.
            </p>
          )}
        </Row>

        <Row
          title={step("specs")}
          note="Values start from the main reference's measured specs, each with a reason."
        >
          {main?.specs ? (
            <>
              <p className="text-meta text-fg-muted">Measured on {main.site.name}:</p>
              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
                {specLines(main.specs).map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-meta text-fg-muted">{k}</dt>
                    <dd className="text-base text-fg tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <p className="text-meta text-fg-muted">
              The main reference's type, spacing and radius.
            </p>
          )}
        </Row>

        <Row
          title={step("components")}
          note="The project's own components first, then matched, installable ones with credit."
        >
          <Call>compare_components({`{ type: "data-table" }`})</Call>
          <p className="mt-3 max-w-2xl text-base text-fg-muted">
            Measured gzip size, headless primitive and licence for each library's version, then the
            source with its credit header.
          </p>
        </Row>

        <Row
          title={step("check")}
          note="The audit runs in the agent's browser at each size and theme, then the server scores it."
        >
          <Out>
            {`FIX: ${before?.fail ?? 0} fail, ${before?.warn ?? 0} warn
✗ accent-stripe   1 accent stripe ("Worth acting on: Priya holds 15 tick…")
✗ type-scale      9 sizes (11/12/12.5/13/13.5/14/15/19/40px)
✗ min-text-size   body text 12px
✗ contrast        27 of 119 text nodes below 4.5:1`}
          </Out>
          <p className="mt-2 text-meta text-fg-muted">The prompt-only dashboard, checked.</p>
        </Row>

        <Row
          title={step("fix")}
          note="Structure before decoration, re-checked until nothing fails."
        >
          <Out>{`PASS: ${after?.fail ?? 0} fail, ${after?.warn ?? 0} warn`}</Out>
          <p className="mt-2 text-meta text-fg-muted">
            The build with the playbook and references, checked the same way.
          </p>
        </Row>
      </ol>
    </section>
  );
}

function Row({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <li className="grid grid-cols-1 gap-4 px-5 py-6 sm:px-8 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] md:gap-10 md:py-8 [&+&]:border-t [&+&]:border-line">
      <div>
        <h3 className="text-ui font-medium text-fg">{title}</h3>
        <p className="mt-1 text-meta leading-relaxed text-fg-muted">{note}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </li>
  );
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
