// The finding that started this: three different briefs, prompt only, came back as one look. The
// three builds overlap like a stack of the same page; the table beside them has both arms' check
// results and the blind judge's pick, and the method and limits sit one click away.
import { cn, Icon } from "@cc/ui";
import {
  ARM_LABELS,
  type Arm,
  BENCH,
  BENCH_DATE,
  BENCH_PATH,
  benchShot,
} from "../../content/design-bench.ts";

const ARMS: Arm[] = ["baseline", "kesai"];

export function Benchmark({ githubRepo }: { githubRepo: string }) {
  return (
    <section
      id="benchmark"
      className="frame scroll-mt-24 py-20 md:py-28"
      aria-labelledby="benchmark-title"
    >
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
        <div className="min-w-0">
          <h2 id="benchmark-title" className="section-title max-w-[18ch] text-fg">
            Without it, three briefs came back as one page
          </h2>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-fg-muted">
            Dashboard, settings and pricing, each asked to <q>not look AI-generated</q>. All three:
            warm paper, serif display, burnt-orange accent, and failed checks in every one. A blind
            judge still preferred them to the With Kesai builds.
          </p>
          {/* A table on wide screens; on narrow ones each brief stacks its three results. */}
          <table className="mt-10 w-full text-left text-base">
            <caption className="sr-only">
              Check results for each brief and arm, and which one the blind judge preferred
            </caption>
            <thead className="max-md:sr-only">
              <tr className="text-meta text-fg-muted">
                <th scope="col" className="pb-3 font-medium">
                  Brief
                </th>
                {ARMS.map((a) => (
                  <th key={a} scope="col" className="pb-3 pl-4 text-right font-medium">
                    {ARM_LABELS[a]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {BENCH.map((b) => (
                <tr
                  key={b.id}
                  className="border-t border-line max-md:grid max-md:gap-3 max-md:py-5"
                >
                  <th scope="row" className="py-4 pr-4 font-medium text-fg max-md:p-0">
                    {b.label}
                  </th>
                  {ARMS.map((a) => (
                    <td
                      key={a}
                      className="py-4 pl-4 text-fg-muted tabular-nums max-md:flex max-md:justify-between max-md:gap-4 max-md:p-0 md:text-right"
                    >
                      <span className="md:hidden">{ARM_LABELS[a]}</span>
                      <span>
                        <span className={cn("block", b.preferred === a && "font-medium text-fg")}>
                          {b.checks[a].fail} failed
                        </span>
                        <span className="block text-meta max-md:text-right">
                          {b.checks[a].warn} warned{b.preferred === a ? ", preferred" : ""}
                        </span>
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <details className="group mt-6 max-w-2xl">
            <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-2 text-base font-medium text-fg [&::-webkit-details-marker]:hidden">
              How we ran it
              <Icon
                name="chevronDown"
                size={16}
                className="text-fg-muted transition-transform duration-200 group-open:rotate-180"
              />
            </summary>
            <div className="mt-3 space-y-3 text-base leading-relaxed text-fg-muted">
              <p>
                Prompt-only builds from 3 Dec; the With Kesai builds re-run on {BENCH_DATE} with the
                current playbook and checker. Same model, same briefs, one build per arm; the Kesai
                agents checked until nothing failed, so their check counts lean their way.
              </p>
              <p>
                One judge from the same model family compared screenshots labelled A and B without
                knowing which was which. It picked the prompt-only build each time, for its
                editorial voice, and named two layout faults in the Kesai builds the checker missed.
                On 3 Dec a similar judge ranked the Kesai builds first. Three briefs is a small
                sample.{" "}
                <a
                  href={`https://github.com/${githubRepo}/${BENCH_PATH}`}
                  className="text-fg underline decoration-line-strong underline-offset-4 hover:decoration-accent"
                >
                  Builds, prompts and verdicts
                </a>
              </p>
            </div>
          </details>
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
            The three prompt-only builds
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
