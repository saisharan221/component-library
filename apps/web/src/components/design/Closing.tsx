// The close: this page, checked by the tool it describes (the real CLI output, dated), then the
// same install bar as the top and the links to go deeper.
import { Icon } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { DOGFOOD } from "../../content/design-bench.ts";
import { HeroAgent } from "../landing/HeroAgent.tsx";

export function Closing({ githubRepo }: { githubRepo: string }) {
  const links = [
    { href: "/sites", label: "Every reference", internal: true },
    { href: "/auth.md", label: "MCP sign-in docs" },
    { href: "/llms.txt", label: "llms.txt" },
    { href: `https://github.com/${githubRepo}`, label: "Source on GitHub" },
  ];
  return (
    <section className="frame py-20 md:py-28" aria-labelledby="dogfood-title">
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
        <div className="min-w-0">
          <h2 id="dogfood-title" className="section-title max-w-[16ch] text-fg">
            This page passes its own check
          </h2>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-fg-muted">
            Checked at {DOGFOOD.viewports}, light and dark, on {DOGFOOD.date}.
          </p>
          <HeroAgent
            title="Add it to your agent."
            note="Free sign-in, no API key."
            more={null}
            reveal={false}
            frosted={false}
            className="mt-10"
          />
          <nav aria-label="More about the MCP" className="mt-8 flex flex-wrap gap-x-6 gap-y-2">
            {links.map((l) =>
              l.internal ? (
                <Link
                  key={l.href}
                  to="/sites"
                  className="group inline-flex min-h-10 items-center gap-1 text-base text-fg-muted transition-colors hover:text-fg"
                >
                  {l.label}
                  <Icon name="arrowRight" size={14} />
                </Link>
              ) : (
                <a
                  key={l.href}
                  href={l.href}
                  className="group inline-flex min-h-10 items-center gap-1 text-base text-fg-muted transition-colors hover:text-fg"
                >
                  {l.label}
                  <Icon name="arrowUpRight" size={14} />
                </a>
              ),
            )}
          </nav>
        </div>
        <div className="min-w-0">
          <pre className="overflow-x-auto rounded-card bg-surface p-5 font-mono text-meta leading-relaxed text-fg shadow-tile sm:p-6">
            <code>
              <span className="text-fg-muted select-none">$ </span>
              {DOGFOOD.command}
              {"\n\n"}
              {DOGFOOD.output}
            </code>
          </pre>
          <details className="group mt-4 max-w-xl">
            <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-2 text-base font-medium text-fg [&::-webkit-details-marker]:hidden">
              About this run
              <Icon
                name="chevronDown"
                size={16}
                className="text-fg-muted transition-transform duration-200 group-open:rotate-180"
              />
            </summary>
            <p className="mt-2 text-base leading-relaxed text-fg-muted">
              Local build before release, with the page's references and three main decisions passed
              as <code className="font-mono text-fg">--ref</code> and{" "}
              <code className="font-mono text-fg">--decision</code>; without them the verdict is
              incomplete, still with no failures. The warnings are advisory.
            </p>
          </details>
        </div>
      </div>
    </section>
  );
}
