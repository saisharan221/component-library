// The pieces the fixed examples share, so thirty fragments read as one product family: the site's
// tokens, its type roles (13/14/15/20/24px) and one frame per fragment. Fragment titles are not
// headings: they are pictures of UI, not sections of this page.
import { cn } from "@cc/ui";
import type { ReactNode } from "react";

/** The fragment's one frame. */
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 rounded-tile bg-surface p-5 text-sm text-fg shadow-tile",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Head({
  title,
  sub,
  action,
}: {
  title: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-base font-semibold">{title}</p>
        {sub && <p className="mt-1 text-meta text-fg-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/** A drawn button: these fragments are pictures, so nothing in them takes focus or reacts. */
export function Btn({
  children,
  tone = "primary",
}: {
  children: ReactNode;
  tone?: "primary" | "accent" | "quiet";
}) {
  return (
    <span
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 text-meta font-medium",
        tone === "primary" && "bg-primary text-primary-fg",
        tone === "accent" && "bg-accent text-accent-fg",
        tone === "quiet" && "bg-surface-2 text-fg",
      )}
    >
      {children}
    </span>
  );
}

const TONE = {
  neutral: "bg-surface-2 text-fg-muted",
  ok: "bg-ok/15 text-fg",
  warn: "bg-warn/20 text-fg",
  danger: "bg-danger/15 text-fg",
  accent: "bg-accent-soft text-fg",
} as const;

/** A state that changes (Past due, Failed). Static metadata stays plain text. */
export function State({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: keyof typeof TONE;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-mini px-2 text-meta font-medium",
        TONE[tone],
      )}
    >
      {children}
    </span>
  );
}

/** Rows of a small table: first column reads left, numbers right, quiet rules between rows. */
export function Rows({ rows, numeric = [] }: { rows: ReactNode[][]; numeric?: number[] }) {
  return (
    <table className="w-full border-collapse text-sm">
      <tbody>
        {rows.map((cells, r) => (
          <tr key={r} className="border-line border-t first:border-t-0">
            {cells.map((c, i) => (
              <td
                key={i}
                className={cn(
                  "py-3 align-middle",
                  i > 0 && "pl-4",
                  i > 0 && "text-fg-muted",
                  numeric.includes(i) && "text-right tabular-nums",
                )}
              >
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Seven daily values as bars; the last bar is today. */
export function Bars({ values, labels }: { values: number[]; labels: string[] }) {
  const max = Math.max(...values);
  return (
    <div className="flex h-24 items-end gap-2">
      {values.map((v, i) => (
        <div key={i} className="flex flex-1 flex-col items-center gap-2">
          <div
            className={
              i === values.length - 1
                ? "w-full rounded-mini bg-accent"
                : "w-full rounded-mini bg-surface-3"
            }
            style={{ height: `${(v / max) * 64}px` }}
          />
          <span className="text-meta text-fg-subtle">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}
