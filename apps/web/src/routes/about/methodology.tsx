import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { fetchChromeSummary } from "../../lib/catalog.functions.ts";
import { breadcrumbJsonLd, jsonLdScript, seo } from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";

const SECTIONS = [
  { id: "inclusion", title: "What gets listed" },
  { id: "previews", title: "How previews are built" },
  { id: "facts", title: "What we measure" },
  { id: "ordering", title: "How entries are ordered" },
  { id: "licences", title: "Licence policy" },
  { id: "corrections", title: "Corrections and opt-out" },
] as const;

export const Route = createFileRoute("/about/methodology")({
  loader: () => fetchChromeSummary(),
  head: () => ({
    ...seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: "Methodology",
      description: `How ${site.SITE_NAME} lists libraries, builds live previews from source, measures facts, orders entries and handles licences.`,
      path: "/about/methodology",
    }),
    scripts: [
      jsonLdScript(
        breadcrumbJsonLd(site.SITE_URL, [
          { name: "About", path: "/about" },
          { name: "Methodology", path: "/about/methodology" },
        ]),
      ),
    ],
  }),
  component: MethodologyPage,
});

const h2 = "mt-14 mb-4 scroll-mt-24 text-2xl font-semibold tracking-[-0.03em] text-fg";
const list = "list-disc space-y-2.5 pl-5 marker:text-fg-subtle";
const code = "rounded-mini bg-surface-2 px-1.5 py-0.5 font-mono text-[0.85em] text-fg";

function MethodologyPage() {
  const data = Route.useLoaderData();
  const [active, setActive] = useState<string>(SECTIONS[0].id);

  useEffect(() => {
    if (typeof IntersectionObserver !== "function") return;
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting);
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    for (const s of SECTIONS) {
      const el = document.getElementById(s.id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, []);

  return (
    <div className="frame grid gap-12 py-20 lg:grid-cols-[14rem_1fr]">
      <nav
        className="hidden lg:sticky lg:top-[calc(var(--header-h)+2rem)] lg:block lg:self-start"
        aria-label="On this page"
      >
        <p className="meta-label mb-3">On this page</p>
        <ul className="space-y-2 text-sm">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                aria-current={active === s.id ? "true" : undefined}
                className={
                  active === s.id ? "text-fg" : "text-fg-muted transition-colors hover:text-fg"
                }
              >
                {s.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <article className="max-w-[42rem] text-base leading-relaxed text-fg-muted">
        <p className="meta-label">Methodology</p>
        <h1 className="mt-3 text-[clamp(2.25rem,5vw,3.25rem)] leading-[1.02] font-medium tracking-[-0.04em] text-fg">
          How it works
        </h1>
        <p className="mt-6 text-lg text-fg">
          Every preview on {site.SITE_NAME} is built from a library's published code and checked by
          a machine before it's shown. Nothing is hand-ranked.
        </p>

        <h2 id="inclusion" className={h2}>
          What gets listed
        </h2>
        <ul className={list}>
          <li>
            Registries in shadcn's public registry index that resolve and aren't marked unavailable,
            plus a curated list of popular npm and HTML/CSS libraries.
          </li>
          <li>
            Each library's GitHub repository is resolved for its licence, stars, last push and
            archive status; its items are classified into component types (date picker, dialog, data
            table…) so the same type can be compared across libraries.
          </li>
          <li>
            Libraries we can't build previews for (other frameworks, closed or paid kits, unclear
            licences) are listed with a link, without previews.
          </li>
          <li>
            Anyone can{" "}
            <Link
              to="/submit"
              className="text-fg underline decoration-line-strong underline-offset-4 hover:decoration-accent"
            >
              submit a library
            </Link>
            .
          </li>
        </ul>

        <h2 id="previews" className={h2}>
          How previews are built
        </h2>
        <ol className="list-decimal space-y-2.5 pl-5 marker:text-fg-subtle">
          <li>
            For each library we create a clean project, install its setup items, then add each
            component with its own install command (<code className={code}>npx shadcn add</code> or{" "}
            <code className={code}>npm i</code>), exactly as you would.
          </li>
          <li>
            Each component is built into a small page in the library's own styling, with React and
            shared code loaded once per library.
          </li>
          <li>
            A quality gate opens every preview in Chromium at desktop width in light and dark, and
            at phone width. It must render within 8 seconds, throw no uncaught errors, load its
            fonts and CSS, show at least 24px of content and not be blank. Previews that fail are
            never shown.
          </li>
          <li>
            Passing previews get light, dark and phone thumbnails, and are served from a separate
            origin inside sandboxed frames, so one library's CSS can never affect another.
          </li>
        </ol>
        {data.previewCount > 0 && (
          <p className="mt-4">
            Today:{" "}
            <span className="text-fg tabular-nums">{data.previewCount.toLocaleString("en")}</span>{" "}
            passing previews from{" "}
            <span className="text-fg tabular-nums">
              {data.previewLibraryCount.toLocaleString("en")}
            </span>{" "}
            {data.previewLibraryCount === 1 ? "library" : "libraries"} (of{" "}
            <span className="text-fg tabular-nums">{data.libraryCount.toLocaleString("en")}</span>{" "}
            indexed), on <span className="text-fg tabular-nums">{data.compareSetCount}</span>{" "}
            compare pages.
          </p>
        )}

        <h2 id="facts" className={h2}>
          What we measure
        </h2>
        <p>
          For each preview: the headless primitive it builds on (Radix UI, Base UI, React Aria, Ark
          UI or none), the engines it uses (for example react-day-picker or TanStack Table), the npm
          packages it adds and their pinned versions, the number of files it adds, and its gzipped
          size beyond code shared with the rest of the library. Keyboard and accessibility behaviour
          is shown as the library ships it; we don't score it.
        </p>

        <h2 id="ordering" className={h2}>
          How entries are ordered
        </h2>
        <p>
          Featured libraries first, then by ranking score, then alphabetically. The ranking score
          combines the shadcn index ranking, GitHub stars (logarithmic), the number of items, and
          recent activity, with a penalty for archived repositories. Featuring is a curation list
          that is never paid for. We never rank by taste.
        </p>

        <h2 id="licences" className={h2}>
          Licence policy
        </h2>
        <ul className={list}>
          <li>
            We build previews only from code with a clear open-source (OSI) licence, read from the
            library's repository.
          </li>
          <li>
            A short, reviewed list of source-available licences that allow use as part of a website
            is also previewed, with the exact licence name shown.
          </li>
          <li>
            Libraries without a stated licence are listed as "Licence not stated", without previews.
          </li>
          <li>
            Each library appears in its own styling. Theme controls on {site.SITE_NAME} change the
            page around a preview, never copied code.
          </li>
          <li>
            Every copy of code starts with a header naming the library, author, licence and source.
          </li>
        </ul>

        <h2 id="corrections" className={h2}>
          Corrections and opt-out
        </h2>
        <p>
          Authors can correct an entry or remove a library at any time. Use the{" "}
          <Link
            to="/submit"
            search={{ kind: "opt_out" }}
            className="text-fg underline decoration-line-strong underline-offset-4 hover:decoration-accent"
          >
            opt-out form
          </Link>{" "}
          and we'll stop indexing it and remove its previews.
        </p>
      </article>
    </div>
  );
}
