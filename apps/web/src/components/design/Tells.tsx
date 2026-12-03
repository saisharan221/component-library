// The tells catalogue, rendered from the same data get_design_playbook serves (@cc/core), so the page
// can't drift from what agents get. Grouped, filterable, each with what it looks like (quoted as a
// sample, since it describes generated output), what to do instead, whether it depends on context,
// and which checks measure it. Four carry a real crop from the prompt-only benchmark builds.
import { TELLS, type Tell } from "@cc/core/design-playbook";
import { cn, toggle } from "@cc/ui";
import { useState } from "react";
import { SPECIMENS } from "../../content/design-bench.ts";

const GROUPS: { id: Tell["group"]; label: string }[] = [
  { id: "text", label: "Text and copy" },
  { id: "marks", label: "Marks and icons" },
  { id: "structure", label: "Structure" },
  { id: "effects", label: "Effects" },
  { id: "template", label: "Templates" },
  { id: "type-colour", label: "Type and colour" },
  { id: "motion", label: "Motion" },
];

const measured = TELLS.filter((t) => t.checks.length > 0).length;

export function Tells() {
  const [group, setGroup] = useState<Tell["group"] | "all">("all");
  const shown = GROUPS.filter((g) => group === "all" || g.id === group);

  return (
    <section id="tells" className="frame scroll-mt-24 py-16 md:py-24" aria-labelledby="tells-title">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end lg:gap-16">
        <h2 id="tells-title" className="section-title max-w-[16ch] text-fg">
          The {TELLS.length} tells it watches for
        </h2>
        <p className="max-w-xl text-lg leading-relaxed text-fg-muted">
          The catalogue agents get from the playbook, rendered from the same file. {measured} are
          measured on the rendered page; the rest are judged on the screenshot. Some depend on
          context, and say when they're fine.
        </p>
      </div>

      <fieldset className="mt-12">
        <legend className="sr-only">Show tells about</legend>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={group === "all"}
            onClick={() => setGroup("all")}
            className={toggle(group === "all", "sm", "h-9 px-4")}
          >
            All {TELLS.length}
          </button>
          {GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={group === g.id}
              onClick={() => setGroup(g.id)}
              className={toggle(group === g.id, "sm", "h-9 px-4")}
            >
              {g.label} {TELLS.filter((t) => t.group === g.id).length}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="mt-12 flex flex-col gap-16">
        {shown.map((g) => (
          <section key={g.id} aria-labelledby={`tells-${g.id}`}>
            <h3 id={`tells-${g.id}`} className="text-2xl font-medium tracking-[-0.03em] text-fg">
              {g.label}
            </h3>
            <div className="mt-6 grid grid-cols-1 gap-x-16 gap-y-10 lg:grid-cols-2">
              {TELLS.filter((t) => t.group === g.id).map((t) => (
                <TellItem key={t.id} tell={t} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
}

function TellItem({ tell }: { tell: Tell }) {
  const specimen = SPECIMENS[tell.id];
  return (
    <article id={`tell-${tell.id}`} className="min-w-0 max-w-2xl scroll-mt-24">
      <h4 className="text-ui font-medium text-fg">{tell.name}</h4>
      <p className="mt-2 text-base leading-relaxed text-fg-muted">
        <samp className="font-sans">{tell.looks}</samp>
      </p>
      <p className="mt-3 text-base leading-relaxed text-fg">
        <span className="font-medium">Instead: </span>
        {tell.instead}
      </p>
      {tell.scope === "context" && tell.unless && (
        <p className="mt-3 text-base leading-relaxed text-fg-muted">
          <span className="font-medium text-fg">Fine when: </span>
          {tell.unless}
        </p>
      )}
      {specimen && (
        <figure className="mt-5">
          <img
            src={specimen.src}
            alt={`Example of this tell: ${specimen.flagged}`}
            width={specimen.width}
            height={specimen.height}
            loading="lazy"
            decoding="async"
            className={cn("w-full rounded-tile shadow-tile", specimen.width < 800 && "max-w-80")}
          />
          <figcaption className="mt-2 text-meta text-fg-muted">{specimen.flagged}</figcaption>
        </figure>
      )}
      <p className="mt-3 text-meta text-fg-muted">
        {tell.checks.length ? (
          <>
            Measured by{" "}
            {tell.checks.map((c, i) => (
              <span key={c}>
                {i > 0 && ", "}
                <code className="font-mono text-meta text-fg">{c}</code>
              </span>
            ))}
          </>
        ) : (
          "Judged on the screenshot"
        )}
      </p>
    </article>
  );
}
