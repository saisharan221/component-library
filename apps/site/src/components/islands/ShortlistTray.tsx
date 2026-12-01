import { useEffect, useState } from "react";
import { shortlist } from "@/lib/store";
import { Icon } from "./Icon";
import { shortlistHref } from "./ShortlistButton";

/** Floating "Shortlist (n)" pill, shown once something is shortlisted. Hidden on /shortlist itself. */
export default function ShortlistTray() {
  const ids = shortlist.use();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || !ids.length || location.pathname.startsWith("/shortlist")) return null;
  return (
    <a
      href={shortlistHref(ids)}
      className="glass fixed right-5 bottom-5 z-[70] flex h-11 items-center gap-2 rounded-full pr-4 pl-3 text-sm font-medium text-fg animate-[pop-in_0.3s_var(--ease-bounce)] hover:brightness-110"
    >
      <span className="flex size-7 items-center justify-center rounded-full bg-star/15 text-star">
        <Icon name="star" size={14} filled />
      </span>
      Shortlist
      <span className="font-mono text-xs text-fg-muted tabular-nums">{ids.length}</span>
    </a>
  );
}
