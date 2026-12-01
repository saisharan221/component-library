// Site footer: a way onward from every page (top comparisons and libraries, the full map), live
// stats, and the switchboard: the wordmark spelled by a wall of toggle switches you can play.
import { cn, Icon, iconButton, kbd } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { ChromeData } from "../lib/catalog.functions.ts";
import { site } from "../lib/site.ts";
import { openCommandMenu } from "./CommandMenu.tsx";
import { Logo } from "./Logo.tsx";
import { Switchboard } from "./Switchboard.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";

const linkClass = "text-ui text-fg-muted transition-colors duration-200 hover:text-fg";

function Column({
  title,
  children,
  more,
}: {
  title: string;
  children: ReactNode;
  more?: ReactNode;
}) {
  return (
    <nav aria-label={title}>
      <h2 className="meta-label mb-6">{title}</h2>
      <ul className="space-y-3.5">
        {children}
        {more && <li>{more}</li>}
      </ul>
    </nav>
  );
}

function MoreLink({ to, children }: { to: "/compare" | "/libraries"; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="group inline-flex items-center gap-1.5 text-ui font-medium text-accent-ink transition-colors hover:text-fg"
    >
      {children}
      <Icon
        name="arrowRight"
        size={14}
        className="transition-transform duration-200 group-hover:translate-x-0.5"
      />
    </Link>
  );
}

const EMPTY: ChromeData = {
  libraryCount: 0,
  previewCount: 0,
  compareSetCount: 0,
  popularSets: [],
  topLibraries: [],
  updatedAt: null,
  githubRepo: "",
  cmsOrigin: null,
};

export function Footer({ data = EMPTY, className }: { data?: ChromeData; className?: string }) {
  const updated = data.updatedAt
    ? new Date(data.updatedAt).toLocaleDateString("en", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : null;
  const stats: [number, string][] = [
    [data.libraryCount, "libraries"],
    [data.previewCount, "live previews"],
    [data.compareSetCount, "comparisons"],
  ];
  const blog = data.cmsOrigin ? `${data.cmsOrigin.replace(/\/+$/, "")}/blog` : null;

  return (
    <footer className={cn("relative mt-36 pb-10", className)}>
      <div className="frame">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <Logo />
          <div className="flex items-center gap-2.5 max-sm:w-full">
            <button
              type="button"
              onClick={openCommandMenu}
              className="flex h-11 w-[19rem] max-w-full items-center gap-3 rounded-full bg-surface px-4.5 text-sm text-fg-subtle shadow-tile transition-colors hover:bg-surface-2 hover:text-fg-muted max-sm:w-full"
            >
              <Icon name="search" size={16} />
              <span>
                {data.previewCount
                  ? `Search ${data.previewCount.toLocaleString("en")} previews`
                  : "Search components and libraries"}
              </span>
              <span className="ml-auto flex gap-1">
                <kbd className={kbd}>⌘</kbd>
                <kbd className={kbd}>K</kbd>
              </span>
            </button>
            {data.githubRepo && (
              <a
                href={`https://github.com/${data.githubRepo}`}
                className={iconButton("secondary", "md", "max-sm:hidden")}
                aria-label="Source on GitHub"
                data-tip="Source on GitHub"
                rel="noopener"
              >
                <Icon name="github" size={17} />
              </a>
            )}
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 max-sm:hidden">
              <ThemeToggle />
            </span>
          </div>
        </div>

        <div className="mt-16 grid grid-cols-2 gap-x-8 gap-y-12 sm:grid-cols-4 lg:grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,13rem)]">
          <Column
            title="Compare"
            more={
              <MoreLink to="/compare">
                {data.compareSetCount ? `All ${data.compareSetCount}` : "All comparisons"}
              </MoreLink>
            }
          >
            {data.popularSets.map((s) => (
              <li key={s.type}>
                <Link to="/compare/$type" params={{ type: s.type }} className={linkClass}>
                  {s.label}
                </Link>
              </li>
            ))}
          </Column>
          <Column
            title="Libraries"
            more={
              <MoreLink to="/libraries">
                {data.libraryCount ? `All ${data.libraryCount}` : "All libraries"}
              </MoreLink>
            }
          >
            {data.topLibraries.map((l) => (
              <li key={l.slug}>
                <Link to="/libraries/$slug" params={{ slug: l.slug }} className={linkClass}>
                  {l.name}
                </Link>
              </li>
            ))}
          </Column>
          <Column title="Browse">
            <li>
              <Link to="/components" className={linkClass}>
                Components
              </Link>
            </li>
            <li>
              <Link to="/libraries" className={linkClass}>
                Libraries
              </Link>
            </li>
            <li>
              <Link to="/shortlist" className={linkClass}>
                Shortlist
              </Link>
            </li>
            <li>
              <Link to="/submit" className={linkClass}>
                Submit a library
              </Link>
            </li>
            {blog && (
              <li>
                <a href={blog} className={linkClass}>
                  Blog
                </a>
              </li>
            )}
          </Column>
          <Column title="About">
            <li>
              <Link to="/about" className={linkClass}>
                About
              </Link>
            </li>
            <li>
              <Link to="/about/methodology" className={linkClass}>
                Methodology
              </Link>
            </li>
            <li>
              <Link to="/about/methodology" hash="licences" className={linkClass}>
                Licence policy
              </Link>
            </li>
            <li>
              <Link to="/submit" search={{ kind: "opt_out" }} className={linkClass}>
                Opt out or correct
              </Link>
            </li>
            <li>
              <a href="/llms.txt" className={linkClass}>
                llms.txt
              </a>
            </li>
          </Column>
          <div className="col-span-2 flex gap-10 sm:col-span-4 lg:col-span-1 lg:flex-col lg:gap-7">
            {stats.map(([n, label]) => (
              <p key={label} className="flex flex-col">
                <span className="text-3xl leading-none font-semibold tracking-tight text-fg tabular-nums">
                  {n.toLocaleString("en")}
                </span>
                <span className="mt-2 text-meta text-fg-subtle">{label}</span>
              </p>
            ))}
          </div>
        </div>
      </div>

      {/* Wider than the text frame, so the switches are big enough to read as switches. */}
      <Switchboard className="mx-auto mt-24 w-[min(100%-var(--frame-x)*2,108rem)]" />

      <div className="frame mt-8 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 text-meta text-fg-subtle">
        <p>{updated ? `Updated ${updated}` : `© ${new Date().getFullYear()} ${site.SITE_NAME}`}</p>
        <p>Not affiliated with any listed library</p>
      </div>
    </footer>
  );
}
