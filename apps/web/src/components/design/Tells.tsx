// The tells catalogue, from the same data get_design_playbook serves (@cc/core), shown the way
// Linear shows tech specs: a short list you scan, the detail one deliberate step away. Groups page
// the 30 tells into lists of at most eight; each row is the tell's name and its fix in one line.
// Picking one shows the same UI fragment drawn as the AI default and as the fix (flip between them),
// what the playbook says about it, and, where we have one, a crop of it in a real build.
// On wide screens the detail sits beside the list; on narrow ones it opens under the picked row.
import { TELLS, type Tell } from "@cc/core/design-playbook";
import { chip, cn, Icon } from "@cc/ui";
import { useEffect, useId, useState } from "react";
import { DEMO_SIZE, DEMOS, demoShot, SPECIMENS } from "../../content/design-bench.ts";
import { tabKeys } from "../landing/mcp-ui.ts";

const GROUPS: { id: Tell["group"]; label: string }[] = [
  { id: "text", label: "Copy" },
  { id: "marks", label: "Marks" },
  { id: "structure", label: "Structure" },
  { id: "effects", label: "Effects" },
  { id: "template", label: "Templates" },
  { id: "type-colour", label: "Type and colour" },
  { id: "motion", label: "Motion" },
];
const GROUP_IDS = GROUPS.map((g) => g.id);
const HAS_DEMO = new Set<string>(DEMOS);

/** The first sentence of the fix, for the scannable row. */
const firstSentence = (text: string) => text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text;
/** What the row doesn't already say: the fix after its first sentence. */
const rest = (text: string) => text.slice(firstSentence(text).length).trim();

/** The first tell of a group, preferring one with a demo. */
const firstOf = (group: Tell["group"]) => {
  const list = TELLS.filter((t) => t.group === group);
  return (list.find((t) => HAS_DEMO.has(t.id)) ?? list[0])?.id ?? "";
};

export function Tells() {
  const [group, setGroup] = useState<Tell["group"]>("marks");
  const [picked, setPicked] = useState<string>(firstOf("marks"));
  const list = TELLS.filter((t) => t.group === group);
  const tell = list.find((t) => t.id === picked) ?? list[0];

  const selectGroup = (g: Tell["group"]) => {
    setGroup(g);
    setPicked(firstOf(g));
  };

  // A shared link (/design#tell-dots) opens with that tell picked and its list in view.
  useEffect(() => {
    const id = location.hash.match(/^#tell-([a-z-]+)$/)?.[1];
    const t = TELLS.find((x) => x.id === id);
    if (!t) return;
    setGroup(t.group);
    setPicked(t.id);
    document.getElementById("tells-panel")?.scrollIntoView();
  }, []);

  return (
    <section id="tells" className="frame scroll-mt-24 py-20 md:py-28" aria-labelledby="tells-title">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end lg:gap-16">
        <h2 id="tells-title" className="section-title max-w-[14ch] text-fg">
          {TELLS.length} tells it checks for
        </h2>
        <p className="max-w-md text-lg leading-relaxed text-fg-muted">
          Pick one to see the AI default next to the fix. Agents get the same list.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Kind of tell"
        className="-mx-1 mt-12 flex gap-2 overflow-x-auto p-1 [scrollbar-width:none]"
        onKeyDown={(e) => tabKeys(e, GROUP_IDS, group, selectGroup)}
      >
        {GROUPS.map((g) => {
          const selected = g.id === group;
          return (
            <button
              key={g.id}
              type="button"
              role="tab"
              id={`tells-tab-${g.id}`}
              data-tab={g.id}
              aria-selected={selected}
              aria-controls="tells-panel"
              tabIndex={selected ? 0 : -1}
              onClick={() => selectGroup(g.id)}
              className={chip(selected, "gap-2")}
            >
              {g.label}
              <span className={selected ? "opacity-70" : "text-fg-muted"}>
                {TELLS.filter((t) => t.group === g.id).length}
              </span>
            </button>
          );
        })}
      </div>

      <div
        id="tells-panel"
        role="tabpanel"
        aria-labelledby={`tells-tab-${group}`}
        className="mt-8 grid scroll-mt-24 grid-cols-1 gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12"
      >
        <ul className="flex min-w-0 flex-col gap-1">
          {list.map((t) => {
            const on = t.id === tell?.id;
            return (
              <li key={t.id}>
                {/* Each row is a link to the tell's own URL (#tell-<id>, shareable), named for the
                    tell alone; it stretches over the row, so the one-line fix reads as text and
                    the whole row still opens it. */}
                <div
                  className={cn(
                    "relative flex items-start gap-3 rounded-item px-4 py-3 transition-colors duration-150 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-accent",
                    on ? "bg-surface-2" : "hover:bg-surface",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <a
                      href={`#tell-${t.id}`}
                      aria-current={on ? "true" : undefined}
                      aria-describedby={`tell-fix-${t.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        setPicked(t.id);
                        history.replaceState(null, "", `#tell-${t.id}`);
                      }}
                      className="text-base font-medium text-fg outline-none after:absolute after:inset-0 after:rounded-item"
                    >
                      {t.name}
                    </a>
                    <p
                      id={`tell-fix-${t.id}`}
                      className="mt-0.5 text-meta leading-relaxed text-fg-muted"
                    >
                      {firstSentence(t.instead)}
                    </p>
                  </div>
                  <Icon
                    name="chevronRight"
                    size={16}
                    className={cn(
                      "mt-1 shrink-0 text-fg-muted transition-transform duration-200 max-lg:rotate-90",
                      on && "max-lg:-rotate-90 lg:text-fg",
                    )}
                  />
                </div>
                {on && (
                  <div className="px-4 pt-4 pb-6 lg:hidden">
                    <Detail tell={t} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <div className="hidden min-w-0 lg:block">
          {tell && (
            <div key={tell.id} className="sticky top-24">
              <Detail tell={tell} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** The picked tell's detail. Its name is on the selected row beside (or above) it, so it isn't
 *  repeated here. */
function Detail({ tell }: { tell: Tell }) {
  const specimen = SPECIMENS[tell.id];
  const demo = HAS_DEMO.has(tell.id);
  return (
    <div className="min-w-0">
      {demo ? (
        <DemoFlip key={tell.id} tell={tell} />
      ) : specimen ? (
        <figure>
          <img
            src={specimen.src}
            alt={`Example: ${specimen.flagged}`}
            width={specimen.width}
            height={specimen.height}
            loading="lazy"
            decoding="async"
            className="w-full rounded-tile shadow-tile"
          />
          <figcaption className="mt-2 text-meta text-fg-muted">{specimen.flagged}</figcaption>
        </figure>
      ) : null}

      <p className={cn("text-base leading-relaxed text-fg-muted", (demo || specimen) && "mt-6")}>
        <samp className="font-sans">{tell.looks}</samp>
      </p>
      <p className="mt-3 text-base leading-relaxed text-fg-muted">{tell.why}</p>
      {rest(tell.instead) && (
        <p className="mt-3 text-base leading-relaxed text-fg">{rest(tell.instead)}</p>
      )}
      {tell.scope === "context" && tell.unless && (
        <p className="mt-3 text-base leading-relaxed text-fg-muted">
          <span className="text-fg">Fine when </span>
          {tell.unless.charAt(0).toLowerCase() + tell.unless.slice(1)}
        </p>
      )}
      <p className="mt-4 text-meta text-fg-muted">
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

      {demo && specimen && (
        <figure className="mt-6">
          <img
            src={specimen.src}
            alt={`In a real build: ${specimen.flagged}`}
            width={specimen.width}
            height={specimen.height}
            loading="lazy"
            decoding="async"
            className="max-h-28 w-auto max-w-full rounded-item object-contain shadow-tile"
          />
          <figcaption className="mt-2 text-meta text-fg-muted">{specimen.flagged}</figcaption>
        </figure>
      )}
    </div>
  );
}

type Side = "slop" | "fixed";
const SIDES: Side[] = ["slop", "fixed"];
const SIDE_LABEL: Record<Side, string> = { slop: "AI default", fixed: "Fixed" };

/** The same fragment twice; the tabs flip between them with a short crossfade (none under
 *  reduced motion). Both images are stacked in one box, so nothing shifts when it flips. */
function DemoFlip({ tell }: { tell: Tell }) {
  // The detail renders once beside the list and once under the row (one hidden by CSS), so ids
  // come from useId rather than the tell.
  const uid = useId();
  const [side, setSide] = useState<Side>("slop");
  return (
    <div>
      <div
        role="tablist"
        aria-label={`${tell.name}: version`}
        className="flex gap-2"
        onKeyDown={(e) => tabKeys(e, SIDES, side, setSide)}
      >
        {SIDES.map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            id={`${uid}-${s}`}
            data-tab={s}
            aria-selected={side === s}
            aria-controls={`${uid}-panel`}
            tabIndex={side === s ? 0 : -1}
            onClick={() => setSide(s)}
            className={chip(side === s, "h-8 px-3")}
          >
            {SIDE_LABEL[s]}
          </button>
        ))}
      </div>
      <div
        id={`${uid}-panel`}
        role="tabpanel"
        aria-labelledby={`${uid}-${side}`}
        className="relative mt-4"
        style={{ aspectRatio: `${DEMO_SIZE.width} / ${DEMO_SIZE.height}` }}
      >
        {SIDES.map((s) => (
          <img
            key={s}
            src={demoShot(tell.id, s)}
            alt={s === side ? `${tell.name}, ${SIDE_LABEL[s].toLowerCase()}` : ""}
            aria-hidden={s === side ? undefined : true}
            width={DEMO_SIZE.width}
            height={DEMO_SIZE.height}
            decoding="async"
            className={cn(
              "absolute inset-0 size-full transition-opacity duration-200 ease-out",
              s === side ? "opacity-100" : "opacity-0",
            )}
          />
        ))}
      </div>
    </div>
  );
}
