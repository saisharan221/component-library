import type { KeyboardEvent } from "react";
import { Icon } from "./Icon.tsx";
import type { IconName } from "./icons.ts";
import { segment, segmented } from "./styles.ts";

export interface Segment<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
}

export interface SegmentedControlProps<T extends string> {
  value: T;
  options: readonly Segment<T>[];
  onChange: (value: T) => void;
  /** Accessible name for the group. */
  label: string;
  className?: string;
}

/** Radio-group semantics: one tab stop, arrow keys move the selection. */
export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
}: SegmentedControlProps<T>) {
  const move = (dir: number) => {
    if (options.length === 0) return;
    const current = options.findIndex((o) => o.value === value);
    const next = options[(Math.max(current, 0) + dir + options.length) % options.length];
    if (next) onChange(next.value);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      move(1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      move(-1);
    }
  };
  const hasSelection = options.some((o) => o.value === value);

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={className ? `${segmented} ${className}` : segmented}
      onKeyDown={onKeyDown}
    >
      {options.map((option, index) => {
        const active = option.value === value;
        const focusable = hasSelection ? active : index === 0;
        return (
          // biome-ignore lint/a11y/useSemanticElements: a styled button is the standard pill radio; native radios can't be styled this way.
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={focusable ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={segment(active)}
          >
            {option.icon && <Icon name={option.icon} size={14} />}
            <span className="max-sm:sr-only">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
