// The finding that started this: three different briefs, prompt only, came back as one look. The
// three builds overlap like a stack of the same page; the table beside them has every arm's check
// result and the blind ranking, and the limits are stated next to the numbers they qualify.
import { cn } from "@cc/ui";
import {
  ARM_LABELS,
  type Arm,
  BENCH,
  BENCH_DATE,
  BENCH_PATH,
  benchShot,
} from "../../content/design-bench.ts";

const ARMS: Arm[] = ["baseline", "playbook", "playbook-refs"];
const RANKS: Record<number, string> = { 1: "first", 2: "second", 3: "third" };

export function Benchmark({ githubRepo }: { githubRepo: string }) {
  return (
    <section
      id="benchmark"
      className="frame scroll-mt-24 py-16 md:py-24"
      aria-labelledby="benchmark-title"
    >
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
        <div className="min-w-0">
          <h2 id="benchmark-title" className="section-title max-w-[18ch] text-fg">
            Without it, three briefs came back as one page
          </h2>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-fg-muted">
            Same model, same closing line: <q className="text-fg">Make it not look AI-generated.</q>{" "}
            With the prompt alone, {BENCH.map((b) => b.subject).join(", ")} all arrived in warm
            paper, a serif display face, mono labels and one burnt-orange accent.
          </p>
        </div>

        {/* Three different products, one look: the prompt-only builds, overlapping. */}
        <figure className="relative min-w-0">
          <div className="relative aspect-[16/12]">
            {BENCH.map((b, i) => (
              <img
                key={b.id}
                src={benchShot(b.id, "baseline")}
                alt={`Prompt-only ${b.label.toLowerCase()} build`}
                width={1440}
                height={900}
                loading="lazy"
                decoding="async"
                className="absolute w-[78%] rounded-tile shadow-lift"
                style={{ left: `${i * 11}%`, top: `${i * 16}%`, zIndex: i }}
              />
            ))}
          </div>
          <figcaption className="mt-4 text-meta text-fg-muted">
            {BENCH.map((b) => b.label).join(", ")}, prompt only. Three products, one palette.
          </figcaption>
        </figure>
      </div>

      {/* A table on wide screens; on narrow ones each brief stacks its three results. */}
      <table className="mt-16 w-full text-left text-base">
        <caption className="sr-only">
          Check results and blind ranking for each brief and arm
        </caption>
        <thead className="max-md:sr-only">
          <tr className="text-meta text-fg-muted">
            <th scope="col" className="pb-3 font-medium">
              Brief
            </th>
            {ARMS.map((a) => (
              <th key={a} scope="col" className="pb-3 text-right font-medium">
                {ARM_LABELS[a]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {BENCH.map((b) => (
            <tr key={b.id} className="border-t border-line max-md:grid max-md:gap-3 max-md:py-5">
              <th scope="row" className="py-4 pr-4 font-medium text-fg max-md:p-0">
                {b.label}
              </th>
              {ARMS.map((a) => (
                <td
                  key={a}
                  className="py-4 text-fg-muted tabular-nums max-md:flex max-md:justify-between max-md:gap-4 max-md:p-0 md:text-right"
                >
                  <span className="md:hidden">{ARM_LABELS[a]}</span>
                  <span>
                    <span className={cn("block", b.rank[a] === 1 && "font-medium text-fg")}>
                      {b.checks[a].fail} failed, {b.checks[a].warn} warned
                    </span>
                    <span className="block text-meta max-md:text-right">
                      Ranked {RANKS[b.rank[a]] ?? b.rank[a]}
                    </span>
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-8 grid max-w-2xl grid-cols-1 gap-6 text-base leading-relaxed text-fg-muted lg:max-w-none lg:grid-cols-2 lg:gap-16">
        <p>
          Run on {BENCH_DATE}: three briefs, one build per arm, one judge from the same model family
          ranking screenshots blind to the arm. The playbook arms checked their own work with the
          same checker, so their check counts lean their way; the blind ranking is the fairer
          signal.
        </p>
        <p>
          References and memory both beat the prompt alone every time, but real references didn't
          clearly beat the playbook on its own at this size.{" "}
          <a
            href={`https://github.com/${githubRepo}/${BENCH_PATH}`}
            className="text-fg underline decoration-line-strong underline-offset-4 hover:decoration-accent"
          >
            Builds, prompts and scores
          </a>
        </p>
      </div>
    </section>
  );
}
