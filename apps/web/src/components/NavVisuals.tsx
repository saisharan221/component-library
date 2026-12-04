// Small drawn previews for the header menus: one scene per page, built from the site's own tokens
// so it stays sharp at any size, follows the theme, and shows exactly one idea per page instead of
// a cropped screenshot. Each scene is static (nothing repaints) and decorative: the row beside it
// is the accessible link, so every scene is aria-hidden.
import { cn, Icon } from "@cc/ui";
import type { ReactNode } from "react";
import type { NavItem } from "../lib/nav.ts";
import { ClientMark } from "./landing/ClientMark.tsx";

const frame = "rounded-item bg-bg";

/** A library's own logo, as the Libraries page shows it (local copies of the catalogue's marks). */
function LibMark({ logo, size = 16 }: { logo: string; size?: number }) {
  return (
    <img
      src={`/media/libraries/${logo}.webp`}
      alt=""
      width={size}
      height={size}
      decoding="async"
      draggable={false}
      className="shrink-0 rounded-full"
    />
  );
}
const caption = "text-2xs text-fg-subtle";

/** One component, every library: the same Button as four libraries draw it. */
function CompareVisual() {
  const samples: { lib: string; logo: string; button: string }[] = [
    { lib: "Astryx", logo: "astryx", button: "rounded-full bg-accent text-accent-fg" },
    { lib: "Origin UI", logo: "coss", button: "rounded-mini bg-fg text-bg" },
    {
      lib: "Magic UI",
      logo: "magicui",
      button: "rounded-item text-fg shadow-[inset_0_0_0_1px_var(--line-strong)]",
    },
    { lib: "Animate UI", logo: "animate-ui", button: "rounded-full bg-surface-3 text-fg" },
  ];
  return (
    <div className="flex h-full flex-col gap-3">
      <p className="flex items-baseline justify-between">
        <span className="text-xs font-medium text-fg">Button</span>
        <span className={caption}>16 libraries</span>
      </p>
      <div className="grid flex-1 grid-cols-2 gap-2">
        {samples.map((s) => (
          <div key={s.lib} className="flex flex-col gap-1">
            <div className={cn(frame, "flex flex-1 items-center justify-center")}>
              <span className={cn("px-3 py-1 text-2xs font-medium", s.button)}>Save</span>
            </div>
            <span className={cn(caption, "flex items-center gap-1.5")}>
              <LibMark logo={s.logo} size={12} />
              {s.lib}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Browse by type: six component types, each drawn as the control itself. */
function ComponentsVisual() {
  const tiles: { label: string; body: ReactNode }[] = [
    {
      label: "Switch",
      body: (
        <span className="flex h-4 w-7 items-center justify-end rounded-full bg-accent px-0.5">
          <span className="size-3 rounded-full bg-accent-fg" />
        </span>
      ),
    },
    {
      label: "Slider",
      body: (
        <span className="relative flex h-1 w-12 rounded-full bg-surface-3">
          <span className="h-full w-7 rounded-full bg-fg" />
          <span className="absolute top-1/2 left-6 size-3 -translate-y-1/2 rounded-full bg-fg" />
        </span>
      ),
    },
    {
      label: "Checkbox",
      body: (
        <span className="flex size-4 items-center justify-center rounded-mini bg-fg text-bg">
          <Icon name="check" size={11} />
        </span>
      ),
    },
    {
      label: "Input",
      body: (
        <span className="w-14 rounded-mini px-1.5 py-0.5 text-2xs text-fg-subtle shadow-[inset_0_0_0_1px_var(--line-strong)]">
          Email
        </span>
      ),
    },
    {
      label: "Badge",
      body: (
        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-2xs text-accent-ink">
          New
        </span>
      ),
    },
    {
      label: "Tabs",
      body: (
        <span className="flex gap-2 text-2xs">
          <span className="font-medium text-fg">One</span>
          <span className="text-fg-subtle">Two</span>
        </span>
      ),
    },
  ];
  return (
    <div className="grid h-full grid-cols-2 gap-2">
      {tiles.map((t) => (
        <div key={t.label} className="flex flex-col gap-1">
          <div className={cn(frame, "flex flex-1 items-center justify-center")}>{t.body}</div>
          <span className={caption}>{t.label}</span>
        </div>
      ))}
    </div>
  );
}

/** The directory: libraries with licence and GitHub stars, as the Libraries page lists them. */
function LibrariesVisual() {
  const libs = [
    { name: "React Bits", logo: "react-bits", licence: "MIT + Commons Clause", stars: "53K" },
    { name: "Astryx", logo: "astryx", licence: "MIT", stars: "35K" },
    { name: "Magic UI", logo: "magicui", licence: "MIT", stars: "24K" },
    { name: "Origin UI", logo: "coss", licence: "MIT", stars: "11K" },
  ];
  return (
    <ul className="flex h-full flex-col justify-center gap-1.5">
      {libs.map((lib) => (
        <li key={lib.name} className={cn(frame, "flex items-center gap-2.5 px-2.5 py-2")}>
          <LibMark logo={lib.logo} size={24} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-medium text-fg">{lib.name}</span>
            <span className={cn(caption, "block truncate")}>{lib.licence}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-2xs text-fg-muted tabular-nums">
            <Icon name="star" size={11} />
            {lib.stars}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Product UI taken apart: a real product's control, then the open-source part that builds it. */
function SitesVisual() {
  return (
    <div className="flex h-full flex-col gap-2">
      <div className={cn(frame, "flex-1 p-2.5")}>
        <p className="text-2xs font-medium text-fg">Grafana</p>
        <div className="mt-2 rounded-mini bg-surface px-2 py-1 text-2xs text-fg">Last 24 hours</div>
        <ul className="mt-1 space-y-0.5 text-2xs text-fg-subtle">
          <li className="px-2">Last 6 hours</li>
          <li className="rounded-mini bg-surface-2 px-2 text-fg">Last 7 days</li>
          <li className="px-2">Last 30 days</li>
        </ul>
      </div>
      <div className="flex items-center gap-2 px-1">
        <Icon name="arrowRight" size={12} className="rotate-90 text-fg-subtle" />
        <span className={caption}>Built with</span>
      </div>
      <div className={cn(frame, "flex items-center justify-between px-2.5 py-2")}>
        <span className="text-xs font-medium text-fg">Time range picker</span>
        <span className={caption}>Ballmac UI</span>
      </div>
    </div>
  );
}

/** What the design workflow produces: a dashboard whose numbers lead, not a template. */
function DesignVisual() {
  const bars = [62, 30, 26, 80, 86, 78, 72, 34, 28, 82, 88, 58];
  return (
    <div className="flex h-full flex-col gap-2.5">
      <p className="text-2xs font-medium text-fg">Support overview</p>
      <div className="grid grid-cols-3 gap-1.5">
        {[
          ["11 min", "First reply"],
          ["1,284", "Tickets"],
          ["212", "Backlog"],
        ].map(([value, label]) => (
          <div key={label} className={cn(frame, "px-2 py-1.5")}>
            <p className="text-xs font-semibold text-fg tabular-nums">{value}</p>
            <p className={caption}>{label}</p>
          </div>
        ))}
      </div>
      <div className={cn(frame, "flex flex-1 items-end gap-1 px-2.5 pt-3 pb-2.5")}>
        {bars.map((h, i) => (
          <span
            key={i}
            className={cn("flex-1 rounded-t-mini", i === 10 ? "bg-accent" : "bg-surface-3")}
            style={{ height: `${h}%` }}
          />
        ))}
      </div>
    </div>
  );
}

/** A tell and its fix: status dots that need a legend, then plain words. */
function TellsVisual() {
  const rows = [
    { name: "checkout-api", up: true },
    { name: "search", up: false },
    { name: "webhooks", up: true },
  ];
  return (
    <div className="grid h-full grid-cols-2 gap-2">
      {[false, true].map((fixed) => (
        <div key={String(fixed)} className="flex flex-col gap-1">
          <span className={cn(caption, "flex items-center gap-1")}>
            <Icon name={fixed ? "check" : "x"} size={11} />
            {fixed ? "Fixed" : "AI default"}
          </span>
          <ul className={cn(frame, "flex flex-1 flex-col justify-center gap-1.5 px-2.5")}>
            {rows.map((r) => (
              <li key={r.name} className="flex items-center gap-1.5 text-2xs text-fg">
                {!fixed && (
                  <span
                    className={cn("size-1.5 shrink-0 rounded-full", r.up ? "bg-ok" : "bg-danger")}
                  />
                )}
                <span className="min-w-0 flex-1 truncate">{r.name}</span>
                {fixed && (
                  <span className={r.up ? "text-fg-subtle" : "font-medium text-warn"}>
                    {r.up ? "Up" : "Down"}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** One command connects the agent; the clients it works with. */
function McpVisual() {
  return (
    <div className="flex h-full flex-col gap-2">
      <div className={cn(frame, "flex-1 p-2.5 font-mono text-2xs leading-relaxed")}>
        <p className="text-fg">
          <span className="text-fg-subtle">$ </span>claude mcp add kesai
        </p>
        <p className="break-all text-fg-subtle">https://mcp.kesai.dev/mcp</p>
        <p className="mt-2 flex items-center gap-1 text-fg-muted">
          <Icon name="check" size={11} />
          Connected
        </p>
      </div>
      <div className="flex items-center gap-1.5 px-1">
        <ClientMark id="claude-code" size={16} className="rounded-mini" />
        <ClientMark id="cursor" size={16} className="rounded-mini" />
        <ClientMark id="codex" size={16} className="rounded-mini" />
        <ClientMark id="vscode" size={16} className="rounded-mini" />
        <span className={cn(caption, "ml-1")}>and more</span>
      </div>
    </div>
  );
}

const VISUALS: Partial<Record<NavItem["key"], () => ReactNode>> = {
  compare: CompareVisual,
  components: ComponentsVisual,
  libraries: LibrariesVisual,
  sites: SitesVisual,
  design: DesignVisual,
  tells: TellsVisual,
  mcp: McpVisual,
};

export function hasNavVisual(item: NavItem): boolean {
  return item.key in VISUALS;
}

/** The drawn preview for a nav item, or nothing when the page has none. */
export function NavVisual({ item }: { item: NavItem }) {
  const Visual = VISUALS[item.key];
  if (!Visual) return null;
  return (
    <div aria-hidden="true" className="size-full p-3 select-none">
      <Visual />
    </div>
  );
}
