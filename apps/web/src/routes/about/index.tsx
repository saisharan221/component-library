import { button, buttonRow, Icon } from "@cc/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { fetchChromeSummary } from "../../lib/catalog.functions.ts";
import { breadcrumbJsonLd, jsonLdScript, seo } from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";

export const Route = createFileRoute("/about/")({
  loader: () => fetchChromeSummary(),
  head: () => ({
    ...seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: "About",
      description: `${site.SITE_NAME} shows the same UI component from many libraries, live and side by side, so you can pick one in minutes.`,
      path: "/about",
    }),
    scripts: [jsonLdScript(breadcrumbJsonLd(site.SITE_URL, [{ name: "About", path: "/about" }]))],
  }),
  component: AboutPage,
});

const DEFAULT_REPO = "saisharan221/component-library";
const REPO_PATTERN = /^[\w.-]+\/[\w.-]+$/;

const num = (n: number) => n.toLocaleString("en");

/** `2 Dec 2026` in UTC, or null for a missing or unparseable timestamp. */
function utcDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

const inlineLink =
  "text-fg underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-accent";

function AboutPage() {
  const data = Route.useLoaderData();
  const has = data.previewCount > 0 && data.previewLibraryCount > 0;
  const repo = REPO_PATTERN.test(data.githubRepo ?? "") ? data.githubRepo : DEFAULT_REPO;
  const repoUrl = `https://github.com/${repo}`;
  const updated = utcDate(data.updatedAt);
  return (
    <article className="frame max-w-3xl py-20">
      <p className="meta-label">About</p>
      <h1 className="mt-3 text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.02] font-medium tracking-[-0.04em]">
        The place where all components meet.
      </h1>
      <div className="mt-10 space-y-5 text-base leading-relaxed text-fg-muted">
        <p>
          Choosing a date picker, a dialog or a data table usually means opening ten tabs, one per
          library. {site.SITE_NAME} puts them on one page instead
          {has ? (
            <>
              : <span className="text-fg tabular-nums">{num(data.previewCount)}</span> live previews
              across <span className="text-fg tabular-nums">{num(data.previewLibraryCount)}</span>{" "}
              {data.previewLibraryCount === 1 ? "library" : "libraries"}, with{" "}
              <span className="text-fg tabular-nums">{num(data.libraryCount)}</span> open-source
              libraries indexed across{" "}
              <span className="text-fg tabular-nums">{num(data.compareSetCount)}</span> compare
              pages.
            </>
          ) : data.libraryCount > 0 ? (
            <>
              , with <span className="text-fg tabular-nums">{num(data.libraryCount)}</span>{" "}
              open-source libraries indexed so far.
            </>
          ) : (
            "."
          )}
        </p>
        <p>
          Every preview is built from the library's own published source and shown in its own
          styling. Each one carries its library, author and licence, and every copy of its code
          starts with a header that says the same. Libraries we haven't built previews for yet are
          still listed, marked as indexed only.
        </p>
        <p>
          Star the ones you like to build a shortlist, then share it with one link. Browsing is free
          and needs no account; connecting your AI agent over MCP uses a free OAuth sign-in. We are
          not affiliated with any listed library.
        </p>
      </div>

      <dl className="mt-12 grid gap-x-8 gap-y-6 border-t border-line/70 pt-8 text-sm sm:grid-cols-3">
        <div className="min-w-0">
          <dt className="meta-label">Made by</dt>
          <dd className="mt-2 text-fg-muted">
            Built and maintained by <span className="font-medium text-fg">Sai Sharan</span> (
            <span className="font-medium text-fg">Videntic</span>).
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="meta-label">Open source</dt>
          <dd className="mt-2 text-fg-muted">
            MIT licence.{" "}
            <a href={repoUrl} target="_blank" rel="noopener noreferrer" className={inlineLink}>
              <span className="inline-flex items-center gap-1">
                Source on GitHub
                <Icon name="arrowUpRight" size={12} />
              </span>
            </a>
          </dd>
        </div>
        {updated && data.updatedAt && (
          <div className="min-w-0">
            <dt className="meta-label">Freshness</dt>
            <dd className="mt-2 text-fg-muted">
              Catalog last updated{" "}
              <time dateTime={data.updatedAt} className="text-fg tabular-nums">
                {updated}
              </time>{" "}
              (UTC).
            </dd>
          </div>
        )}
      </dl>

      <div className={`${buttonRow} mt-10`}>
        <Link to="/about/methodology" className={button("primary", "lg")}>
          How it works
          <Icon name="arrowRight" size={16} />
        </Link>
        <Link
          to="/submit"
          search={{ kind: "opt_out" }}
          className={button("secondary", "lg")}
          data-tip="Correct or remove a library"
        >
          Opt out
        </Link>
      </div>
    </article>
  );
}
