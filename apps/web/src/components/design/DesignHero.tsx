// /design hero: what it is and how to add it on the left, the result on the right of the fold: the
// same brief built twice by the same model, prompt only against Kesai's workflow, in one frame you
// drag across. The brief tabs switch between the three benchmark briefs.
import { button, chip, Icon } from "@cc/ui";
import { useState } from "react";
import { ARM_LABELS, BENCH, type BenchBrief, benchShot } from "../../content/design-bench.ts";
import { HeroAgent } from "../landing/HeroAgent.tsx";
import { tabKeys, useCopied } from "../landing/mcp-ui.ts";
import { BeforeAfter } from "./BeforeAfter.tsx";

const ASK = "Build the analytics dashboard. Make it not look AI-generated.";

export function DesignHero({ checkCount }: { checkCount: number }) {
  const [briefId, setBriefId] = useState<BenchBrief["id"]>("dashboard");
  const brief = BENCH.find((b) => b.id === briefId) ?? BENCH[0];
  const { copied, copy } = useCopied();
  const ids = BENCH.map((b) => b.id);
  if (!brief) return null;
  const before = brief.checks.baseline;
  const after = brief.checks[brief.best];

  return (
    <section className="frame pt-12 pb-16 md:pt-20 md:pb-24" aria-labelledby="design-title">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16">
        <h1
          id="design-title"
          className="max-w-[16ch] text-[clamp(2.5rem,6vw,4.25rem)] leading-none font-medium tracking-[-0.045em] text-fg"
        >
          Design from real products, not the model's defaults
        </h1>
        <div>
          <p className="max-w-xl text-lg leading-relaxed text-fg-muted lg:pt-3">
            Kesai's MCP gives Claude Code, Cursor and Codex a design workflow: shipped product
            screens to study, components that match them, and {checkCount} checks on the rendered
            page. One connection, free.
          </p>
          <HeroAgent
            title="Add it to your agent."
            note="Free sign-in, no API key."
            more={null}
            reveal={false}
            frosted={false}
            className="mt-8"
          />
          <p className="mt-4 text-meta leading-relaxed text-fg-muted">
            Then ask: <q className="text-fg">{ASK}</q>{" "}
            <button
              type="button"
              className={button("ghost", "sm", "tip-end -my-2 gap-1 align-middle")}
              onClick={() => copy("ask", ASK, "Prompt copied")}
              aria-label="Copy the example prompt"
              data-tip="Copy the example prompt"
            >
              <Icon name={copied === "ask" ? "check" : "copy"} size={13} />
              <span aria-live="polite">{copied === "ask" ? "Copied" : "Copy"}</span>
            </button>
          </p>
        </div>
      </div>

      <div
        id="bench-panel"
        role="tabpanel"
        aria-labelledby={`bench-tab-${brief.id}`}
        className="relative isolate mt-12 overflow-hidden rounded-stage p-3 sm:p-6 lg:mt-16 lg:p-10"
      >
        <img
          src="/media/dunes.webp"
          alt=""
          width={2048}
          height={1152}
          decoding="async"
          fetchPriority="low"
          className="absolute inset-0 -z-10 size-full object-cover"
        />
        <BeforeAfter
          key={brief.id}
          before={{ src: benchShot(brief.id, "baseline"), label: ARM_LABELS.baseline }}
          after={{ src: benchShot(brief.id, brief.best), label: "With Kesai" }}
          width={1440}
          height={900}
          name={`Compare the ${brief.label.toLowerCase()} builds`}
          eager={brief.id === "dashboard"}
          className="shadow-lift"
        />
      </div>

      <div className="mt-5 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div
          role="tablist"
          aria-label="Benchmark brief"
          className="flex shrink-0 gap-2"
          onKeyDown={(e) => tabKeys(e, ids, briefId, setBriefId)}
        >
          {BENCH.map((b) => {
            const selected = b.id === briefId;
            return (
              <button
                key={b.id}
                type="button"
                role="tab"
                data-tab={b.id}
                id={`bench-tab-${b.id}`}
                aria-controls="bench-panel"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => setBriefId(b.id)}
                className={chip(selected)}
              >
                {b.label}
              </button>
            );
          })}
        </div>
        <p className="max-w-xl text-base leading-relaxed text-fg-muted md:text-right">
          The same model built {brief.subject} twice. Prompt only: {before.fail} checks failed. With
          Kesai's {ARM_LABELS[brief.best].toLowerCase()}:{" "}
          {after.fail === 0 ? "none failed" : `${after.fail} failed`}, and a blind judge ranked it
          first.{" "}
          <a
            href="#benchmark"
            className="text-fg underline decoration-line-strong underline-offset-4 hover:decoration-accent"
          >
            How we ran it
          </a>
        </p>
      </div>
    </section>
  );
}
