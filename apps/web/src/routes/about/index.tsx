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

function AboutPage() {
  const data = Route.useLoaderData();
  const has = data.previewCount > 0;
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
              :{" "}
              <span className="text-fg tabular-nums">{data.previewCount.toLocaleString("en")}</span>{" "}
              live previews from{" "}
              <span className="text-fg tabular-nums">{data.libraryCount.toLocaleString("en")}</span>{" "}
              libraries, across <span className="text-fg tabular-nums">{data.compareSetCount}</span>{" "}
              compare pages.
            </>
          ) : (
            "."
          )}
        </p>
        <p>
          Every preview is built from the library's own published source and shown in its own
          styling. Each one carries its library, author and licence, and every copy of its code
          starts with a header that says the same.
        </p>
        <p>
          Star the ones you like to build a shortlist, then share it with one link. It's free to
          browse and needs no account. We are not affiliated with any listed library.
        </p>
      </div>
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
