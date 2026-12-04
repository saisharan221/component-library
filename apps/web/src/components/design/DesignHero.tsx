// /design hero: what it is and the one line to add it, then the proof straight away: the same brief
// built twice by the same model, prompt only against Kesai's workflow, shown live (the agents' real
// HTML in a sandboxed frame) with a toggle between the two. The brief tabs switch between the three
// benchmark briefs; the line under it is the result in numbers.
import { button, chip, Icon } from "@cc/ui";
import { useState } from "react";
import {
  ARM_LABELS,
  type Arm,
  BENCH,
  type BenchBrief,
  benchShot,
  benchShotPhone,
  buildSrc,
} from "../../content/design-bench.ts";
import { HeroAgent } from "../landing/HeroAgent.tsx";
import { tabKeys, useCopied } from "../landing/mcp-ui.ts";
import { LiveBuild } from "./LiveBuild.tsx";

const ASK = "Build the analytics dashboard. Make it not look AI-generated.";
const ARMS: Arm[] = ["baseline", "kesai"];
const failed = (n: number) =>
  n === 0 ? "No checks failed" : `${n} ${n === 1 ? "check" : "checks"} failed`;

export function DesignHero({ checkCount }: { checkCount: number }) {
  const [briefId, setBriefId] = useState<BenchBrief["id"]>("dashboard");
  const [arm, setArm] = useState<Arm>("baseline");
  const brief = BENCH.find((b) => b.id === briefId) ?? BENCH[0];
  const { copied, copy } = useCopied();
  const ids = BENCH.map((b) => b.id);
  if (!brief) return null;

  return (
    <section className="frame pt-12 pb-20 md:pt-20 md:pb-28" aria-labelledby="design-title">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16">
        <h1
          id="design-title"
          className="max-w-[16ch] text-[clamp(2.5rem,6vw,4.25rem)] leading-none font-medium tracking-[-0.045em] text-fg"
        >
          Design from real products, not the model's defaults
        </h1>
        <div>
          <p className="max-w-lg text-lg leading-relaxed text-fg-muted lg:pt-3">
            An MCP for Claude Code, Cursor and Codex: real product references, matching components
            and {checkCount} checks on the rendered page. Free.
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

      {/* The same brief, built twice: the agents' real HTML, live. The two builds lay out
          differently, so they flip rather than split. */}
      <div className="mt-12 flex flex-wrap items-center justify-between gap-3 lg:mt-16">
        <div
          role="tablist"
          aria-label="Benchmark brief"
          className="flex gap-2"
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
        <fieldset className="flex gap-2">
          <legend className="sr-only">Which build to show</legend>
          {ARMS.map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={a === arm}
              onClick={() => setArm(a)}
              className={chip(a === arm)}
            >
              {ARM_LABELS[a]}
            </button>
          ))}
        </fieldset>
      </div>

      <div
        id="bench-panel"
        role="tabpanel"
        aria-labelledby={`bench-tab-${brief.id}`}
        className="relative isolate mt-4 overflow-hidden rounded-stage sm:p-6 lg:p-10"
      >
        <img
          src="/media/dunes.webp"
          alt=""
          width={2048}
          height={1152}
          decoding="async"
          fetchPriority="low"
          className="absolute inset-0 -z-10 hidden size-full object-cover sm:block"
        />
        <div
          key={brief.id}
          className="relative aspect-[390/844] overflow-hidden rounded-tile bg-white shadow-lift sm:aspect-[1440/900]"
        >
          {ARMS.map((a) => (
            <LiveBuild
              key={a}
              src={buildSrc(brief.id, a)}
              poster={{ desktop: benchShot(brief.id, a), phone: benchShotPhone(brief.id, a) }}
              title={`${brief.label} brief, ${ARM_LABELS[a].toLowerCase()}`}
              active={a === arm}
            />
          ))}
        </div>
      </div>

      <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3 text-base">
        <div>
          <dt className="text-meta text-fg-muted">{ARM_LABELS.baseline}</dt>
          <dd className="text-fg tabular-nums">{failed(brief.checks.baseline.fail)}</dd>
        </div>
        <div>
          <dt className="text-meta text-fg-muted">{ARM_LABELS.kesai}</dt>
          <dd className="text-fg tabular-nums">
            {failed(brief.checks.kesai.fail)}
            {brief.preferred === "kesai" && ", preferred in a blind comparison"}
          </dd>
        </div>
        <div className="self-end">
          <a
            href="#benchmark"
            className="inline-flex min-h-6 items-center text-meta text-fg-muted underline decoration-line-strong underline-offset-4 hover:text-fg"
          >
            How we ran it
          </a>
        </div>
      </dl>
    </section>
  );
}
