import { Icon } from "@cc/ui";
import { Link, useRouterState } from "@tanstack/react-router";
import { shortlist, shortlistSearch } from "../lib/store.ts";

/** Floating "Shortlist (n)" pill, shown once something is shortlisted. Hidden on /shortlist. */
export function ShortlistTray() {
  const ids = shortlist.use();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (!ids.length || pathname.startsWith("/shortlist")) return null;
  return (
    <Link
      to="/shortlist"
      search={shortlistSearch(ids)}
      className="glass fixed right-6 bottom-6 z-[70] flex h-12 items-center gap-2.5 rounded-full pr-5 pl-4 text-sm font-medium text-fg transition-transform duration-200 animate-[pop-in_0.3s_var(--ease-bounce)] hover:-translate-y-0.5"
    >
      <Icon name="star" size={16} filled className="text-star" />
      Shortlist
      <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-accent px-1.5 font-mono text-2xs font-medium text-accent-fg tabular-nums">
        {ids.length}
      </span>
    </Link>
  );
}
