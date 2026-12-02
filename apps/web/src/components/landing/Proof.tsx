// The scale of the index. Each number rolls into place like an odometer as it comes into view.
import { useReveal } from "../../lib/reveal.ts";
import { Odometer } from "./primitives.tsx";
import type { LandingStats } from "./types.ts";

export interface ProofProps {
  stats: LandingStats;
}

const fmt = (n: number) =>
  n >= 10_000 ? `${Math.round(n / 1000).toLocaleString("en")}K` : n.toLocaleString("en");

export function Proof({ stats }: ProofProps) {
  const ref = useReveal<HTMLElement>();
  const cells = [
    { label: "Libraries", value: stats.libraries },
    { label: "Live previews", value: stats.previews },
    { label: "Comparisons", value: stats.compareSets },
    { label: "Items indexed", value: stats.items },
  ];
  if (cells.every((c) => c.value === 0)) return null;
  return (
    <section
      ref={ref}
      className="landing-defer frame py-12 [--cis:22rem] md:py-16"
      aria-label="In numbers"
    >
      <dl className="grid grid-cols-2 gap-x-8 gap-y-14 md:grid-cols-4" data-stagger="">
        {cells.map((s) => (
          <div key={s.label} className="flex flex-col gap-4">
            <dt className="meta-label order-2">{s.label}</dt>
            <dd className="proof-num order-1 tabular-nums">
              <Odometer text={fmt(s.value)} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
