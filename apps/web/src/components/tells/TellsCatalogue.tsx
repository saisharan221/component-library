// The tells catalogue on /design/tells: a reference people bookmark and share. Every tell gets its
// own anchor (#tell-<id>), a live example drawn as the AI default and as the fix, and the
// playbook's own words for what it looks like, why it reads as generated and what to do instead.
// Laid out by category with an index that stays in view (a sidebar from 1024px, a chip row below);
// search and the measured/judged filter live in the URL so a filtered view can be shared too.
import { TELLS, type Tell } from "@cc/core/design-playbook";
import { chip, chipCount, cn, Icon, iconButton, input } from "@cc/ui";
import { type ReactNode, useEffect, useMemo, useRef } from "react";
import { SPECIMENS } from "../../content/design-bench.ts";
import { useActiveId } from "../../lib/use-active-id.ts";
import { useCopied } from "../landing/mcp-ui.ts";
import { EXAMPLES } from "./examples/index.ts";
import { MEASURED, TELL_GROUPS, tellAnchor } from "./groups.ts";
import { SpecimenPair } from "./Specimen.tsx";

export type Measure = "all" | "measured" | "judged";

const MEASURES: { id: Measure; label: string; count: number }[] = [
  { id: "all", label: "All", count: TELLS.length },
  { id: "measured", label: "Measured", count: MEASURED },
  { id: "judged", label: "Judged on screenshot", count: TELLS.length - MEASURED },
];

const groupLabel = (g: Tell["group"]) => TELL_GROUPS.find((x) => x.id === g)?.label ?? g;
const haystack = (t: Tell) =>
  [t.id, t.name, t.looks, t.why, t.instead, t.unless ?? "", t.checks.join(" "), groupLabel(t.group)]
    .join(" ")
    .toLowerCase();
const HAYSTACK = new Map(TELLS.map((t) => [t.id, haystack(t)]));

export function TellsCatalogue({
  q,
  measure,
  onChange,
}: {
  q: string;
  measure: Measure;
  onChange: (next: { q?: string; measure?: Measure }) => void;
}) {
  const query = q.trim().toLowerCase();
  const shown = useMemo(
    () =>
      TELLS.filter(
        (t) =>
          (measure === "all" || (measure === "measured") === t.checks.length > 0) &&
          (!query || query.split(/\s+/).every((w) => HAYSTACK.get(t.id)?.includes(w))),
      ),
    [query, measure],
  );
  const groups = TELL_GROUPS.map((g) => ({
    ...g,
    tells: shown.filter((t) => t.group === g.id),
  })).filter((g) => g.tells.length > 0);
  const ids = shown.map((t) => tellAnchor(t.id));
  const active = useActiveId(ids, "-25% 0px -65% 0px");
  const activeGroup = shown.find((t) => tellAnchor(t.id) === active)?.group ?? groups[0]?.id;
  const filtered = shown.length < TELLS.length;

  return (
    <div className="mt-12 grid gap-10 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-16">
      <nav
        aria-label="Tells"
        className="hidden lg:sticky lg:top-[calc(var(--header-h)+2rem)] lg:block lg:max-h-[calc(100dvh-var(--header-h)-3rem)] lg:self-start lg:overflow-y-auto lg:pb-6"
      >
        <ul className="flex flex-col gap-6">
          {groups.map((g) => (
            <li key={g.id}>
              <a
                href={`#group-${g.id}`}
                className="text-sm font-semibold text-fg hover:text-accent-ink"
              >
                {g.label}
              </a>
              <ul className="mt-2 flex flex-col">
                {g.tells.map((t) => {
                  const on = active === tellAnchor(t.id);
                  return (
                    <li key={t.id}>
                      <a
                        href={`#${tellAnchor(t.id)}`}
                        aria-current={on ? "location" : undefined}
                        className={cn(
                          "block py-1 text-meta transition-colors duration-150",
                          on ? "font-medium text-fg" : "text-fg-muted hover:text-fg",
                        )}
                      >
                        {t.name}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      </nav>

      <div className="min-w-0">
        <Filters
          q={q}
          measure={measure}
          onChange={onChange}
          count={shown.length}
          filtered={filtered}
        />

        <GroupChips groups={groups} active={activeGroup} />

        {shown.length === 0 ? (
          <div className="mt-16 max-w-md">
            <p className="text-lg text-fg">No tell matches “{q.trim()}”.</p>
            <button
              type="button"
              onClick={() => onChange({ q: "", measure: "all" })}
              className={cn(chip(false), "mt-4")}
            >
              Clear search
            </button>
          </div>
        ) : (
          groups.map((g) => (
            <section
              key={g.id}
              id={`group-${g.id}`}
              aria-labelledby={`group-${g.id}-title`}
              className="mt-16 scroll-mt-8 max-lg:scroll-mt-20 first-of-type:mt-12"
            >
              <h2
                id={`group-${g.id}-title`}
                className="text-2xl font-semibold tracking-tight text-fg"
              >
                {g.label}
              </h2>
              <div className="mt-8 flex flex-col gap-20">
                {g.tells.map((t) => (
                  <TellEntry key={t.id} tell={t} />
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}

function Filters({
  q,
  measure,
  onChange,
  count,
  filtered,
}: {
  q: string;
  measure: Measure;
  onChange: (next: { q?: string; measure?: Measure }) => void;
  count: number;
  filtered: boolean;
}) {
  const box = useRef<HTMLInputElement>(null);
  // "/" jumps to search, as on most reference sites; not while typing elsewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (el?.closest("input,textarea,select,[contenteditable=true]")) return;
      e.preventDefault();
      box.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <div className="relative max-w-md">
        <Icon
          name="search"
          size={16}
          className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-fg-subtle"
        />
        <label htmlFor="tells-search" className="sr-only">
          Search tells
        </label>
        <input
          ref={box}
          id="tells-search"
          type="search"
          value={q}
          onChange={(e) => onChange({ q: e.target.value })}
          placeholder="Search tells"
          autoComplete="off"
          spellCheck={false}
          className={cn(input, "h-11 pr-4 pl-11 text-base")}
        />
      </div>
      <fieldset className="flex min-w-0 flex-wrap items-center gap-2">
        <legend className="sr-only">Filter by how it is checked</legend>
        {MEASURES.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={measure === m.id}
            onClick={() => onChange({ measure: m.id })}
            className={chip(measure === m.id)}
          >
            {m.label}
            <span className={chipCount(measure === m.id)}>{m.count}</span>
          </button>
        ))}
        <p className="ml-1 text-meta text-fg-muted" aria-live="polite">
          {filtered ? `${count} of ${TELLS.length} shown` : ""}
        </p>
      </fieldset>
    </div>
  );
}

/** Below 1024px the index is a row of category chips that stays under the header. */
function GroupChips({
  groups,
  active,
}: {
  groups: { id: Tell["group"]; label: string; tells: Tell[] }[];
  active: Tell["group"] | undefined;
}) {
  const row = useRef<HTMLDivElement>(null);
  // Keep the current category's chip in view without moving the page.
  useEffect(() => {
    const r = row.current;
    const el = r?.querySelector<HTMLElement>(`[data-group="${active}"]`);
    if (!r || !el) return;
    const left = el.offsetLeft - r.offsetLeft;
    if (left < r.scrollLeft || left + el.offsetWidth > r.scrollLeft + r.clientWidth)
      r.scrollTo({ left: Math.max(0, left - 16) });
  }, [active]);
  if (groups.length < 2) return null;
  return (
    <nav
      aria-label="Categories"
      className="sticky top-[var(--header-h)] z-30 -mx-1 mt-8 bg-bg py-3 lg:hidden"
    >
      <div ref={row} className="flex gap-2 overflow-x-auto px-1 [scrollbar-width:none]">
        {groups.map((g) => (
          <a
            key={g.id}
            href={`#group-${g.id}`}
            data-group={g.id}
            aria-current={g.id === active ? "location" : undefined}
            className={chip(g.id === active)}
          >
            {g.label}
            <span className={chipCount(g.id === active)}>{g.tells.length}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}

function TellEntry({ tell }: { tell: Tell }) {
  const example = EXAMPLES[tell.id];
  const wild = SPECIMENS[tell.id];
  const anchor = tellAnchor(tell.id);
  const { copied, copy } = useCopied();
  return (
    <article
      id={anchor}
      aria-labelledby={`${anchor}-title`}
      className="scroll-mt-8 max-lg:scroll-mt-20"
    >
      <div className="flex items-center gap-2">
        <h3 id={`${anchor}-title`} className="text-xl font-semibold tracking-tight text-fg">
          <a
            href={`#${anchor}`}
            className="hover:underline hover:decoration-line-strong hover:underline-offset-4"
          >
            {tell.name}
          </a>
        </h3>
        <button
          type="button"
          aria-label={`Copy link to ${tell.name}`}
          data-tip="Copy link"
          onClick={() =>
            copy(tell.id, `${location.origin}${location.pathname}#${anchor}`, "Link copied")
          }
          className={iconButton("ghost", "sm", "shrink-0")}
        >
          <Icon name={copied === tell.id ? "check" : "link"} size={16} />
        </button>
      </div>

      {example && (
        <div className="mt-5">
          <SpecimenPair
            name={tell.name}
            slop={example.slop}
            fixed={example.fixed}
            replayable={example.replayable}
          />
        </div>
      )}

      <dl className="mt-8 grid max-w-3xl gap-x-8 gap-y-4 text-base leading-relaxed sm:grid-cols-[11rem_minmax(0,1fr)]">
        <Fact term="Looks like">
          <samp className="font-sans text-fg-muted">{tell.looks}</samp>
        </Fact>
        <Fact term="Why it reads as generated">
          <span className="text-fg-muted">{tell.why}</span>
        </Fact>
        <Fact term="Fix">
          <span className="text-fg">{tell.instead}</span>
        </Fact>
        {tell.unless && (
          <Fact term="Fine when">
            <span className="text-fg-muted">
              {tell.unless.charAt(0).toLowerCase() + tell.unless.slice(1)}
            </span>
          </Fact>
        )}
        <Fact term="Checked by">
          {tell.checks.length ? (
            <span className="flex flex-wrap gap-2">
              {tell.checks.map((c) => (
                <code
                  key={c}
                  className="rounded-mini bg-surface-2 px-2 py-1 font-mono text-meta text-fg"
                >
                  {c}
                </code>
              ))}
            </span>
          ) : (
            <span className="text-fg-muted">Judged on the screenshot</span>
          )}
        </Fact>
      </dl>

      {wild && (
        <figure className="mt-8 max-w-3xl">
          <img
            src={wild.src}
            alt={`Seen in a real build: ${tell.name}`}
            width={wild.width}
            height={wild.height}
            loading="lazy"
            decoding="async"
            className="h-auto max-h-40 w-auto max-w-full rounded-item object-contain object-left shadow-tile"
          />
          <figcaption className="mt-2 text-meta text-fg-muted">
            Seen in the wild. {wild.flagged}
          </figcaption>
        </figure>
      )}
    </article>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="contents">
      <dt className="text-meta font-medium text-fg-subtle sm:pt-1">{term}</dt>
      <dd className="-mt-3 sm:mt-0">{children}</dd>
    </div>
  );
}
