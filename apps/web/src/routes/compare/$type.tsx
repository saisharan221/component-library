import {
  type CompareEntry,
  type CompareSearchParams,
  compareSearchSchema,
  LEAD_TYPES,
  TYPE_GROUPS,
  typeGroup,
  typeLabel,
} from "@cc/core";
import { avatar, button, chip, chipCount, Icon } from "@cc/ui";
import {
  createFileRoute,
  Link,
  type SearchSchemaInput,
  stripSearchParams,
} from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  Breadcrumbs,
  CompareGrid,
  type CompareState,
  crumbLink,
} from "../../components/CompareGrid.tsx";
import { fetchComparePage } from "../../lib/catalog.functions.ts";
import {
  breadcrumbJsonLd,
  canonicalUrl,
  encodePathSegment,
  jsonLdScript,
  seo,
} from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";

// Keep canonical URLs clean: default-valued params are omitted from the URL.
const SEARCH_DEFAULTS = compareSearchSchema.parse({});

/** Every param is optional in links; invalid values fall back to defaults when parsed. */
type CompareSearchInput = Partial<CompareSearchParams> & SearchSchemaInput;

export const Route = createFileRoute("/compare/$type")({
  validateSearch: (search: CompareSearchInput) => compareSearchSchema.parse(search),
  search: { middlewares: [stripSearchParams(SEARCH_DEFAULTS)] },
  loader: ({ params }) => fetchComparePage({ data: { type: params.type } }),
  head: ({ params, loaderData }) => {
    const page = loaderData?.page;
    const label = page?.label ?? typeLabel(params.type);
    const path = `/compare/${encodePathSegment(params.type)}`;
    const libCount = page?.libraryCount ?? 0;
    const title = libCount
      ? `${label}: ${libCount} libraries compared live`
      : `${label} components compared`;
    const description = libCount
      ? `${libCount} ${label.toLowerCase()} components from different libraries, live and side by side, with licence, install command and measured facts for each.`
      : `Compare ${label.toLowerCase()} components across open-source UI libraries.`;
    const scripts = [
      jsonLdScript(
        breadcrumbJsonLd(site.SITE_URL, [
          { name: "Compare", path: "/compare" },
          { name: label, path },
        ]),
      ),
    ];
    if (page?.entries.length) {
      scripts.push(jsonLdScript(itemListOf(title, page.entries)));
    }
    return {
      ...seo({ siteUrl: site.SITE_URL, siteName: site.SITE_NAME, title, description, path }),
      scripts,
    };
  },
  component: CompareType,
});

function itemListOf(name: string, entries: CompareEntry[]) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: entries.length,
    itemListElement: entries.map((e, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "SoftwareSourceCode",
        name: `${e.library} ${e.title}`,
        url: canonicalUrl(site.SITE_URL, e.componentUrl),
        ...(e.homepage ? { codeRepository: e.homepage } : {}),
        license: e.licence,
        programmingLanguage: e.adapter === "html" ? "HTML" : "TypeScript",
        ...(e.author ? { author: { "@type": "Person", name: e.author } } : {}),
      },
    })),
  };
}

interface SwitcherType {
  type: string;
  label: string;
  libraryCount: number;
}

/** Every compared type in one stable order (most compared first), so pills don't jump around. */
function switcherTypes(
  type: string,
  label: string,
  libraryCount: number,
  siblings: SwitcherType[],
): SwitcherType[] {
  const lead = (t: string) => {
    const i = LEAD_TYPES.indexOf(t);
    return i === -1 ? Number.POSITIVE_INFINITY : i;
  };
  const all = siblings.some((s) => s.type === type)
    ? siblings
    : [...siblings, { type, label, libraryCount }];
  return [...all].sort(
    (a, b) =>
      lead(a.type) - lead(b.type) ||
      b.libraryCount - a.libraryCount ||
      a.label.localeCompare(b.label),
  );
}

/** One-click jump between compared types; the current one stays centred in view. */
function TypeSwitcher({ current, types }: { current: string; types: SwitcherType[] }) {
  const railRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const rail = railRef.current;
    const pill = rail?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!rail || !pill) return;
    // Scroll the rail only (scrollIntoView would also move the page).
    rail.scrollLeft = pill.offsetLeft - rail.clientWidth / 2 + pill.offsetWidth / 2;
  }, [current]);
  return (
    <nav aria-label="Compared component types" className="-mx-[var(--frame-x)] mt-8 lg:hidden">
      <div
        ref={railRef}
        className="relative flex gap-2 overflow-x-auto px-[var(--frame-x)] pb-1 [mask-image:linear-gradient(to_right,transparent,#000_var(--frame-x),#000_calc(100%-var(--frame-x)),transparent)] [scrollbar-width:none]"
      >
        {types.map((t) => {
          const on = t.type === current;
          return (
            <Link
              key={t.type}
              to="/compare/$type"
              params={{ type: t.type }}
              aria-current={on ? "page" : undefined}
              className={chip(on)}
            >
              {t.label}
              <span className={chipCount(on)}>{t.libraryCount}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

interface Glance {
  value: string;
  label: string;
  note: string;
}

/** Four measured facts about this field, each with the library it comes from. */
function atAGlance(entries: CompareEntry[], libCount: number): Glance[] {
  const sized = entries
    .filter(
      (e): e is CompareEntry & { sizeKB: number } => typeof e.sizeKB === "number" && e.sizeKB > 0,
    )
    .sort((a, b) => a.sizeKB - b.sizeKB);
  const lightest = sized[0];
  const tally = new Map<string, number>();
  for (const e of entries) {
    const bases = e.facts.primitives.length
      ? e.facts.primitives
      : [e.adapter === "html" ? "No JavaScript" : "Plain React"];
    for (const p of bases) tally.set(p, (tally.get(p) ?? 0) + 1);
  }
  const [base, baseCount] = [...tally].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  const open = entries.filter((e) => /MIT|Apache|BSD|ISC|MPL/i.test(e.licence)).length;
  const out: Glance[] = [
    { value: String(libCount), label: "Libraries, live", note: "Open any or all at once" },
  ];
  if (lightest)
    out.push({ value: `${lightest.sizeKB} KB`, label: "Lightest", note: lightest.library });
  if (base)
    out.push({ value: `${baseCount} of ${entries.length}`, label: "Most common base", note: base });
  out.push({
    value: `${open} of ${entries.length}`,
    label: "Open-source licence",
    note: "MIT, Apache, BSD and similar",
  });
  return out;
}

function CompareType() {
  const { type } = Route.useParams();
  const { page, dbConfigured } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const label = page?.label ?? typeLabel(type);
  const entries = page?.entries ?? [];
  const libCount = page?.libraryCount ?? 0;

  const state = useMemo<CompareState>(
    () => ({
      view: search.view,
      mode: search.mode,
      filter: search.filter,
      only: search.only,
      pick: search.pick ? search.pick.split(",").filter(Boolean) : [],
    }),
    [search.view, search.mode, search.filter, search.only, search.pick],
  );
  const onStateChange = useCallback(
    (patch: Partial<CompareState>) => {
      const { pick, ...rest } = patch;
      navigate({
        search: (prev) => ({
          ...prev,
          ...rest,
          ...(pick ? { pick: pick.length ? pick.join(",") : undefined } : {}),
        }),
        replace: true,
        resetScroll: false,
      });
    },
    [navigate],
  );

  const marks = [...new Map(entries.filter((e) => e.logo).map((e) => [e.lib, e])).values()].slice(
    0,
    5,
  );
  const group = TYPE_GROUPS.find((g) => g.id === typeGroup(type));
  const siblings = (page?.siblings ?? []).filter((s) => group && typeGroup(s.type) === group.id);
  const switcher = useMemo(
    () => switcherTypes(type, label, libCount, page?.siblings ?? []),
    [type, label, libCount, page?.siblings],
  );

  return (
    <>
      <section className="frame pt-10 pb-10 sm:pt-14 lg:pt-8">
        <Breadcrumbs
          trail={[
            <Link key="compare" to="/compare" className={crumbLink}>
              Compare
            </Link>,
          ]}
          current={label}
        />
        <div className="mt-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
          <h1 className="text-5xl leading-none font-medium tracking-[-0.045em] sm:text-7xl lg:text-5xl">
            {label}
          </h1>
          {libCount > 0 && (
            <div className="flex items-center gap-3 pb-1">
              <span className="flex -space-x-2" aria-hidden="true">
                {marks.map((e) => (
                  <img
                    key={e.lib}
                    src={e.logo ?? ""}
                    alt=""
                    width={28}
                    height={28}
                    className={avatar}
                    title={e.library}
                  />
                ))}
              </span>
              <span className="text-ui text-fg-muted">
                <span className="font-medium text-fg tabular-nums">{libCount}</span> libraries
              </span>
            </div>
          )}
        </div>
        {switcher.length > 1 && <TypeSwitcher current={type} types={switcher} />}
      </section>

      {entries.length === 0 ? (
        <section className="frame">
          <div className="hairline flex flex-col items-start gap-4 rounded-stage p-8 sm:p-12">
            <h2 className="text-2xl font-semibold tracking-[-0.03em]">
              No live {label.toLowerCase()} previews yet
            </h2>
            <p className="max-w-2xl text-fg-muted">
              {dbConfigured
                ? `Nothing has been published for this type. If you maintain a library with a ${label.toLowerCase()}, submit it and it will show up here once previews are built.`
                : "This deployment has no database configured, so there's nothing to compare yet."}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to="/compare" className={button("secondary", "md")}>
                All comparisons
              </Link>
              <Link to="/submit" className={button("ghost", "md")}>
                Submit a library
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <>
          <section className="frame pb-12" aria-label="At a glance">
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {atAGlance(entries, libCount).map((g) => (
                <div key={g.label} className="flex flex-col rounded-card bg-surface p-5">
                  <dt className="meta-label order-2 mt-3">{g.label}</dt>
                  <dd className="order-1 text-3xl leading-none font-medium tracking-tight text-fg tabular-nums">
                    {g.value}
                  </dd>
                  <dd className="order-3 mt-1 truncate text-meta text-fg-subtle">{g.note}</dd>
                </div>
              ))}
            </dl>
          </section>
          <div className="frame relative">
            <CompareGrid
              entries={entries}
              typeLabel={label}
              variant="page"
              state={state}
              onStateChange={onStateChange}
            />
          </div>
          <section
            className="frame mt-32 grid gap-x-12 gap-y-6 md:grid-cols-[14rem_1fr]"
            aria-labelledby="about"
          >
            <h2 id="about" className="text-xl font-semibold tracking-[-0.025em]">
              About this comparison
            </h2>
            <div className="max-w-2xl space-y-3 text-sm leading-relaxed text-fg-muted">
              <p>
                {entries.length} {label.toLowerCase()} entries from {libCount} libraries, each
                rendered from its own source in its own default styling.
              </p>
              <p>
                Entries are ordered featured first, then by registry ranking, then by name. We never
                rank by taste. Copied code always keeps a header with the library, author, licence
                and source.
              </p>
            </div>
          </section>
        </>
      )}

      {group && siblings.length > 0 && (
        <nav
          className="frame mt-20 grid gap-x-12 gap-y-6 md:grid-cols-[14rem_1fr]"
          aria-labelledby="more"
        >
          <h2 id="more" className="text-xl font-semibold tracking-[-0.025em]">
            More {group.label.toLowerCase()}
          </h2>
          <div className="flex flex-wrap gap-2.5">
            {siblings.map((s) => (
              <Link
                key={s.type}
                to="/compare/$type"
                params={{ type: s.type }}
                className={chip(false)}
              >
                {s.label}
                <Icon name="arrowRight" size={13} className="text-fg-subtle" />
              </Link>
            ))}
            <Link to="/compare" className={chip(false, "text-fg")}>
              All comparisons
            </Link>
          </div>
        </nav>
      )}
    </>
  );
}
