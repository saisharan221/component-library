// "Try in my theme": off by default, registry entries only, never changes copied code. Sends shadcn
// CSS variables to each preview as ?theme=<base64url JSON>; the preview runtime applies them
// before paint.
import { cn, segment, segmented } from "@cc/ui";
import { useState } from "react";

export interface PreviewTheme {
  /** oklch hue of the primary colour */
  hue: number;
  chroma: number;
  /** rem */
  radius: number;
  font: "default" | "system" | "serif" | "mono";
}

const PRESETS: { name: string; hue: number; chroma: number }[] = [
  { name: "Amber", hue: 55, chroma: 0.17 },
  { name: "Rose", hue: 10, chroma: 0.19 },
  { name: "Violet", hue: 295, chroma: 0.2 },
  { name: "Blue", hue: 255, chroma: 0.19 },
  { name: "Teal", hue: 185, chroma: 0.13 },
  { name: "Green", hue: 145, chroma: 0.17 },
];

const FONTS: Record<PreviewTheme["font"], string | null> = {
  default: null,
  system: "ui-sans-serif, system-ui, sans-serif",
  serif: "ui-serif, Georgia, serif",
  mono: "ui-monospace, SFMono-Regular, monospace",
};

const FONT_LABELS: Record<PreviewTheme["font"], string> = {
  default: "Library",
  system: "System",
  serif: "Serif",
  mono: "Mono",
};

const PRIMARY_L = 0.62;

const primaryOf = (t: PreviewTheme) => `oklch(${PRIMARY_L} ${t.chroma} ${t.hue})`;

export const DEFAULT_PREVIEW_THEME: PreviewTheme = {
  hue: 55,
  chroma: 0.17,
  radius: 0.625,
  font: "default",
};

/** The theme as a base64url JSON object of CSS variables. */
export function encodeTheme(t: PreviewTheme): string {
  const vars: Record<string, string> = {
    "--primary": primaryOf(t),
    "--primary-foreground": "oklch(0.985 0 0)",
    "--ring": primaryOf(t),
    "--radius": `${t.radius}rem`,
  };
  const font = FONTS[t.font];
  if (font) vars["--font-sans"] = font;
  return btoa(JSON.stringify(vars)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** oklch → relative luminance, for the WCAG contrast warning. */
function luminance(l: number, c: number, hDeg: number): number {
  const h = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const r = clamp(4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_);
  const g = clamp(-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_);
  const bl = clamp(-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_);
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
}

export function primaryContrast(t: PreviewTheme): number {
  const fg = luminance(0.985, 0, 0);
  const bg = luminance(PRIMARY_L, t.chroma, t.hue);
  return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
}

/** A pill switch drawn after a visually hidden checkbox (`peer`). */
export const switchTrack =
  "relative h-5 w-9 shrink-0 rounded-full bg-surface-3 transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-accent after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-fg after:transition-transform peer-checked:after:translate-x-4 peer-checked:after:bg-accent-fg";

/** "Try in my theme": an on/off switch, then colour, radius and font. Used inside the View menu. */
export function ThemeControls({
  value,
  onChange,
}: {
  value: PreviewTheme | null;
  onChange: (t: PreviewTheme | null) => void;
}) {
  const [draft, setDraft] = useState<PreviewTheme>(value ?? DEFAULT_PREVIEW_THEME);
  const update = (patch: Partial<PreviewTheme>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    if (value) onChange(next);
  };
  const contrast = primaryContrast(draft);
  return (
    <div>
      <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium text-fg">
        Try in my theme
        <input
          type="checkbox"
          className="peer sr-only"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked ? draft : null)}
        />
        <span aria-hidden="true" className={switchTrack} />
      </label>
      <p className="mt-1 text-xs text-fg-subtle">
        shadcn registry entries only. Copied code is unchanged.
      </p>
      {value && (
        <div className="mt-3">
          <fieldset className="flex gap-2" aria-label="Colour">
            {PRESETS.map((p) => (
              <button
                key={p.name}
                type="button"
                aria-label={p.name}
                aria-pressed={draft.hue === p.hue}
                onClick={() => update({ hue: p.hue, chroma: p.chroma })}
                className="size-7 rounded-full transition-transform hover:scale-110 aria-pressed:ring-2 aria-pressed:ring-fg aria-pressed:ring-offset-2 aria-pressed:ring-offset-bg-raised"
                style={{ background: `oklch(${PRIMARY_L} ${p.chroma} ${p.hue})` }}
              />
            ))}
          </fieldset>
          {contrast < 4.5 && (
            <p className="mt-2 text-xs text-warn">
              Text on this colour is below WCAG AA ({contrast.toFixed(1)}:1).
            </p>
          )}
          <input
            type="range"
            min={0}
            max={1.25}
            step={0.125}
            value={draft.radius}
            onChange={(e) => update({ radius: Number(e.target.value) })}
            className="mt-3 w-full accent-[var(--accent)]"
            aria-label="Radius"
          />
          <fieldset className={cn(segmented, "mt-3")} aria-label="Font">
            {(Object.keys(FONT_LABELS) as PreviewTheme["font"][]).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={draft.font === f}
                className={segment(draft.font === f)}
                onClick={() => update({ font: f })}
              >
                {FONT_LABELS[f]}
              </button>
            ))}
          </fieldset>
        </div>
      )}
    </div>
  );
}
