// Questions: an accessible disclosure list (buttons with aria-expanded controlling regions), with
// the panel height animating open and closed.
import { Icon } from "@cc/ui";
import { useId, useState } from "react";
import { FAQ, type QA } from "../../content/faq.ts";
import { useReveal } from "../../lib/reveal.ts";
import { SplitText } from "./primitives.tsx";

export interface FaqProps {
  items?: readonly QA[];
}

export function Faq({ items = FAQ }: FaqProps) {
  const ref = useReveal<HTMLElement>();
  const base = useId();
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set());
  const toggle = (i: number) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  if (items.length === 0) return null;
  return (
    <section
      ref={ref}
      className="frame grid gap-10 py-16 md:py-24 lg:grid-cols-[minmax(0,20rem)_1fr] lg:gap-16"
      aria-labelledby="faq-title"
    >
      <div>
        <SplitText
          id="faq-title"
          className="section-title lg:sticky lg:top-[calc(var(--header-h)+2rem)]"
          lines={["Questions."]}
        />
      </div>
      <div className="border-t border-line" data-stagger="">
        {items.map((it, i) => {
          const isOpen = open.has(i);
          const btn = `${base}-q${i}`;
          const panel = `${base}-a${i}`;
          return (
            <div
              key={it.q}
              className="faq-item border-b border-line"
              data-open={isOpen ? "true" : "false"}
            >
              <h3 className="text-base font-medium tracking-[-0.01em]">
                <button
                  id={btn}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panel}
                  onClick={() => toggle(i)}
                  className="flex w-full cursor-pointer items-center justify-between gap-6 py-5 text-left text-fg transition-colors hover:text-fg-muted"
                >
                  {it.q}
                  <span className="faq-icon flex size-8 shrink-0 items-center justify-center text-fg-subtle">
                    <Icon name="x" size={14} className="rotate-45" />
                  </span>
                </button>
              </h3>
              <section id={panel} aria-labelledby={btn} className="faq-panel" inert={!isOpen}>
                <div>
                  <p className="max-w-2xl pb-6 text-ui leading-relaxed text-fg-muted">{it.a}</p>
                </div>
              </section>
            </div>
          );
        })}
      </div>
    </section>
  );
}
