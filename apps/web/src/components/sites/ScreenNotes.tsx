// Why a site's screens work: each reviewed screen's patterns (each links to the gallery filtered
// by it), its notes, and what was measured on the page, so the reasons come with numbers. Only
// approved reference screens carry notes; others are left out.
import { patternLabel, type ScreenSpecs } from "@cc/core/sites";
import { badge, cn } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import type { ScreenView } from "../../lib/sites.server.ts";

const DENSITY: Record<string, string> = { dense: "Dense", balanced: "Balanced", airy: "Airy" };

function px(values: readonly number[] | undefined): string | null {
  return values?.length ? `${values.join(", ")}px` : null;
}

const SWATCHES: { key: keyof NonNullable<ScreenSpecs["palette"]>; label: string }[] = [
  { key: "background", label: "Background" },
  { key: "surface", label: "Surface" },
  { key: "text", label: "Text" },
  { key: "mutedText", label: "Muted text" },
  { key: "border", label: "Border" },
  { key: "accent", label: "Accent" },
];

export function Palette({ palette }: { palette: NonNullable<ScreenSpecs["palette"]> }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {SWATCHES.map(({ key, label }) => {
        const hex = palette[key];
        return hex ? (
          <span
            key={key}
            title={`${label} ${hex}`}
            className="size-5 rounded-full shadow-[inset_0_0_0_1px_var(--line-strong)]"
            style={{ backgroundColor: hex }}
          >
            <span className="sr-only">
              {label} {hex}
            </span>
          </span>
        ) : null;
      })}
    </span>
  );
}

function ScreenNote({ screen, titled }: { screen: ScreenView; titled: boolean }) {
  const s = screen.specs;
  const facts = [
    { label: "Type", value: px(s?.typeSizes), sub: s?.fonts?.join(", ") },
    {
      label: "Spacing",
      value: px(s?.spacing),
      sub: s?.grid ? `${s.grid}px grid` : undefined,
    },
    { label: "Radius", value: px(s?.radius) },
    { label: "Controls", value: s?.controlHeight ? `${s.controlHeight}px tall` : null },
    {
      label: "Accents",
      value: s?.accentCount === undefined ? null : String(s.accentCount),
    },
    { label: "Density", value: screen.density ? (DENSITY[screen.density] ?? null) : null },
  ].filter((f) => f.value);
  const measured = s ? Object.values(s.method) : [];
  const fromScreenshot = measured.some((m) => m !== "dom");

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {titled && <h3 className="text-base font-semibold tracking-[-0.015em]">{screen.title}</h3>}
        {screen.patterns.length > 0 && (
          <span className="flex flex-wrap gap-1.5">
            {screen.patterns.map((p) => (
              <Link
                key={p}
                to="/sites"
                search={{ pattern: p }}
                className={cn(badge, "transition-colors hover:bg-surface-3 hover:text-fg")}
                title={`More ${patternLabel(p).toLowerCase()} screens`}
              >
                {patternLabel(p)}
              </Link>
            ))}
          </span>
        )}
      </div>
      <ul className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {screen.why.map((note) => (
          <li key={note} className="text-sm leading-relaxed text-fg">
            {note}
          </li>
        ))}
      </ul>
      {(facts.length > 0 || s?.palette) && (
        <>
          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 xl:grid-cols-7">
            {facts.map((f) => (
              <div key={f.label} className="min-w-0">
                <dt className="text-meta text-fg-subtle">{f.label}</dt>
                <dd
                  className={cn(
                    "mt-0.5 text-sm text-fg [overflow-wrap:anywhere]",
                    f.label !== "Density" && "font-mono tabular-nums",
                  )}
                >
                  {f.value}
                </dd>
                {f.sub && <dd className="text-meta text-fg-muted">{f.sub}</dd>}
              </div>
            ))}
            {s?.palette && (
              <div className="min-w-0">
                <dt className="text-meta text-fg-subtle">Colours</dt>
                <dd className="mt-1">
                  <Palette palette={s.palette} />
                </dd>
              </div>
            )}
          </dl>
          <p className="mt-3 text-meta text-fg-subtle">
            {fromScreenshot
              ? "Measured from the page when it was captured; some values are set by hand."
              : "Measured from the page's computed styles when it was captured."}
          </p>
        </>
      )}
    </div>
  );
}

/**
 * Every reviewed screen of the site, the one in view first: what each is a reference for, why it
 * works and what was measured. Screens without approved notes are left out.
 */
export function ScreenNotes({
  screens,
  current,
  className,
}: {
  screens: readonly ScreenView[];
  current?: string;
  className?: string;
}) {
  const reviewed = screens
    .filter((s) => s.why.length > 0)
    .sort((a, b) => Number(b.slug === current) - Number(a.slug === current));
  if (!reviewed.length) return null;
  const many = reviewed.length > 1;
  return (
    <section aria-labelledby="screen-why" className={cn("min-w-0", className)}>
      <h2 id="screen-why" className="text-xl font-semibold tracking-[-0.025em]">
        {many ? "Why these screens work" : "Why this screen works"}
      </h2>
      <div className="mt-6 flex flex-col gap-12">
        {reviewed.map((screen) => (
          <ScreenNote key={screen.slug} screen={screen} titled={many} />
        ))}
      </div>
    </section>
  );
}
