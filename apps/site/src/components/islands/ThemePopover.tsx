// "Try in my theme" (04.5): off by default, registry entries only, never changes copied code.
// Sends shadcn CSS variables to each preview as ?theme=<base64url JSON>; the preview's head script
// applies them before paint (apps/previews/pipeline/runtime/head.html).
import { useEffect, useRef, useState } from "react";
import { iconButton, segment, segmented } from "@/lib/styles";
import { Icon } from "./Icon";

export interface PreviewTheme {
  hue: number; // oklch hue of the primary colour
  chroma: number;
  radius: number; // rem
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
const PRIMARY_L = 0.62;

const primaryOf = (t: PreviewTheme) => `oklch(${PRIMARY_L} ${t.chroma} ${t.hue})`;

export function encodeTheme(t: PreviewTheme) {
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

// oklch → relative luminance, for the WCAG contrast warning.
function luminance(l: number, c: number, hDeg: number) {
  const h = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const r = Math.min(1, Math.max(0, 4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_));
  const g = Math.min(1, Math.max(0, -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_));
  const bl = Math.min(1, Math.max(0, -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_));
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
}
export function primaryContrast(t: PreviewTheme) {
  const fg = luminance(0.985, 0, 0);
  const bg = luminance(PRIMARY_L, t.chroma, t.hue);
  return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
}

export default function ThemePopover({ value, onChange }: { value: PreviewTheme | null; onChange: (t: PreviewTheme | null) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<PreviewTheme>(value ?? { hue: 55, chroma: 0.17, radius: 0.625, font: "default" });
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (e.stopPropagation(), setOpen(false));
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const update = (patch: Partial<PreviewTheme>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    if (value) onChange(next);
  };
  const contrast = primaryContrast(draft);

  return (
    <div ref={ref} className="relative">
      <button type="button" className={iconButton(value ? "accent" : "ghost", "md")} aria-pressed={Boolean(value)} aria-expanded={open} aria-label="Try in my theme" data-tip="Try in my theme" onClick={() => setOpen(!open)}>
        <Icon name="sparkle" size={16} />
      </button>
      {open && (
        <div role="dialog" aria-label="Try in my theme" className="absolute right-0 top-11 z-40 w-[300px] rounded-[16px] bg-bg-raised p-4 shadow-[var(--shadow-pop)] animate-[pop-in_0.18s_var(--ease-out)]">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">Try in my theme</p>
            <label className="flex cursor-pointer items-center gap-2 text-[13px] text-fg-muted">
              {value ? "On" : "Off"}
              <input type="checkbox" className="peer sr-only" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked ? draft : null)} />
              <span className="relative h-5 w-9 rounded-full bg-surface-3 transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-accent after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-fg after:transition-transform peer-checked:after:translate-x-4" />
            </label>
          </div>
          <p className="mt-1 text-xs text-fg-subtle">shadcn registry entries only. Copied code is unchanged.</p>

          <p className="mt-4 mb-2 label-mono">Colour</p>
          <div className="flex gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.name}
                type="button"
                aria-label={p.name}
                aria-pressed={draft.hue === p.hue}
                onClick={() => update({ hue: p.hue, chroma: p.chroma })}
                className="size-7 rounded-full shadow-[inset_0_0_0_1px_var(--line-strong)] transition-transform hover:scale-110 aria-pressed:ring-2 aria-pressed:ring-fg aria-pressed:ring-offset-2 aria-pressed:ring-offset-bg-raised"
                style={{ background: `oklch(${PRIMARY_L} ${p.chroma} ${p.hue})` }}
              />
            ))}
          </div>
          {contrast < 4.5 && <p className="mt-2 text-xs text-warn">Text on this colour is below WCAG AA ({contrast.toFixed(1)}:1).</p>}

          <p className="mt-4 mb-2 label-mono">Radius</p>
          <input type="range" min={0} max={1.25} step={0.125} value={draft.radius} onChange={(e) => update({ radius: Number(e.target.value) })} className="w-full accent-[var(--accent)]" aria-label="Radius" />

          <p className="mt-4 mb-2 label-mono">Font</p>
          <div className={segmented}>
            {(["default", "system", "serif", "mono"] as const).map((f) => (
              <button key={f} type="button" aria-pressed={draft.font === f} className={segment(draft.font === f)} onClick={() => update({ font: f })}>
                {f === "default" ? "Library" : f[0].toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
