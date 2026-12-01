import { segment, segmented } from "@/lib/styles";
import { Icon } from "./Icon";
import type { IconName } from "@/lib/icons";

export interface Segment<T extends string> { value: T; label: string; icon?: IconName }
/** Radio-group semantics: one tab stop, arrow keys move the selection. */
export function SegmentedControl<T extends string>({ value, options, onChange, label }: { value: T; options: Segment<T>[]; onChange: (v: T) => void; label: string }) {
  const move = (dir: number) => {
    const i = options.findIndex((o) => o.value === value);
    onChange(options[(i + dir + options.length) % options.length].value);
  };
  return (
    <div role="radiogroup" aria-label={label} className={segmented} onKeyDown={(e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); move(1); }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); move(-1); }
    }}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} tabIndex={o.value === value ? 0 : -1} onClick={() => onChange(o.value)} className={segment(o.value === value)}>
          {o.icon && <Icon name={o.icon} size={14} />}
          <span className="max-sm:sr-only">{o.label}</span>
        </button>
      ))}
    </div>
  );
}
export default SegmentedControl;
