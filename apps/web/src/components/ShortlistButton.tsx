import { cn, Icon, iconButton } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { shortlist, shortlistSearch, toast } from "../lib/store.ts";

/** Header entry point: a star with the count as a badge once something is starred. The badge
 *  pops once when something is added, so the user sees where their pick went. */
export function ShortlistButton() {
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
  return (
    <Link
      to="/shortlist"
      search={shortlistSearch(ids)}
      className={iconButton("ghost", "md", "relative")}
      aria-label={n ? `Shortlist, ${n} items` : "Shortlist"}
      data-tip="Shortlist"
    >
      <Icon name="star" size={17} />
      {n > 0 && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 font-mono text-2xs leading-none text-accent-fg tabular-nums transition-transform duration-300",
            bump && "scale-125",
          )}
        >
          {n}
        </span>
      )}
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
