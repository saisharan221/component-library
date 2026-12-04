import { button, cn, Icon } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { shortlist, shortlistSearch, toast } from "../lib/store.ts";

/** Header entry point: star + count. Pulses once when something is added. With `hideWhenEmpty`
 *  it only appears once something is starred, so an empty "0" never takes a slot in the bar. */
export function ShortlistButton({ hideWhenEmpty = false }: { hideWhenEmpty?: boolean }) {
  const ids = shortlist.use();
  const [bump, setBump] = useState(false);
  const previous = useRef<number | null>(null);
  useEffect(() => {
    const before = previous.current;
    previous.current = ids.length;
    if (before === null || ids.length <= before) return;
    setBump(true);
    const t = setTimeout(() => setBump(false), 400);
    return () => clearTimeout(t);
  }, [ids.length]);
  const n = ids.length;
  if (hideWhenEmpty && n === 0) return null;
  return (
    <Link
      to="/shortlist"
      search={shortlistSearch(ids)}
      className={button("ghost", "md", "gap-1.5 px-2.5")}
      aria-label={`Shortlist, ${n} items`}
    >
      <Icon
        name="star"
        size={16}
        filled={n > 0}
        className={cn(
          "transition-transform duration-300",
          n > 0 && "text-star",
          bump && "scale-125",
        )}
      />
      <span className="font-mono text-xs tabular-nums">{n}</span>
    </Link>
  );
}

/** Star toggle for one preview, used on tiles and cards. */
export function ShortlistToggle({
  id,
  name,
  className,
}: {
  id: string;
  name: string;
  className?: string;
}) {
  const ids = shortlist.use();
  const picked = ids.includes(id);
  return (
    <button
      type="button"
      aria-pressed={picked}
      aria-label={picked ? `Remove ${name} from shortlist` : `Shortlist ${name}`}
      data-tip={picked ? "Remove from shortlist" : "Add to shortlist"}
      onClick={() => {
        const on = shortlist.toggle(id);
        toast(on ? `${name} shortlisted` : `${name} removed`, on ? "ok" : "default");
      }}
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-full text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg",
        picked && "text-star hover:text-star",
        className,
      )}
    >
      <Icon name="star" size={16} filled={picked} />
    </button>
  );
}
