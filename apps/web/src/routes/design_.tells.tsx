// /design/tells: the catalogue of tells of AI-generated UI, each with a live example drawn as the
// AI default and as the fix. The list is the playbook's own (@cc/core/design-playbook TELLS), the
// same one get_design_playbook serves agents, so the page and the MCP never drift.
import { TELLS } from "@cc/core/design-playbook";
import { createFileRoute, Link, type SearchSchemaInput, useNavigate } from "@tanstack/react-router";
import { MEASURED, TELLS_PATH, tellAnchor } from "../components/tells/groups.ts";
import { type Measure, TellsCatalogue } from "../components/tells/TellsCatalogue.tsx";
import { breadcrumbJsonLd, itemListJsonLd, jsonLdScript, seo } from "../lib/seo.ts";
import { site } from "../lib/site.ts";

interface TellsSearch {
  q?: string;
  measure?: Exclude<Measure, "all">;
}

const TITLE = `${TELLS.length} tells of AI-generated UI, and the fix for each`;
const DESCRIPTION = `Dot separators, accent stripes, icon tiles, eyebrows and ${TELLS.length - 4} more patterns that make an interface look AI-generated. Each one drawn live as the AI default and as the fix, with why it reads as generated.`;

export const Route = createFileRoute("/design_/tells")({
  validateSearch: (search: Record<string, unknown> & SearchSchemaInput): TellsSearch => ({
    ...(typeof search.q === "string" && search.q.trim() ? { q: search.q.slice(0, 80) } : {}),
    ...(search.measure === "measured" || search.measure === "judged"
      ? { measure: search.measure }
      : {}),
  }),
  head: () => ({
    ...seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: TITLE,
      description: DESCRIPTION,
      path: TELLS_PATH,
      image: `${site.SITE_URL.replace(/\/+$/, "")}/og-tells.png`,
      imageWidth: 1200,
      imageHeight: 630,
    }),
    scripts: [
      jsonLdScript([
        breadcrumbJsonLd(site.SITE_URL, [
          { name: "Design", path: "/design" },
          { name: "Tells", path: TELLS_PATH },
        ]),
        itemListJsonLd(
          site.SITE_URL,
          "Tells of AI-generated UI",
          TELLS.map((t) => ({ name: t.name, path: `${TELLS_PATH}#${tellAnchor(t.id)}` })),
        ),
      ]),
    ],
  }),
  component: TellsPage,
});

function TellsPage() {
  const { q = "", measure = "all" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <div className="frame pt-16 pb-28 md:pt-20">
      <h1 className="section-title max-w-[18ch] text-fg">
        {TELLS.length} tells of AI-generated UI
      </h1>
      <p className="mt-6 max-w-2xl text-lg leading-relaxed text-fg-muted">
        Each one drawn live as the AI default and as the fix. Kesai's{" "}
        <Link
          to="/design"
          className="text-fg underline decoration-line-strong underline-offset-4 hover:decoration-accent"
        >
          design workflow
        </Link>{" "}
        measures {MEASURED} of them on the rendered page and judges the rest on a screenshot.
      </p>
      <TellsCatalogue
        q={q}
        measure={measure}
        onChange={(next) =>
          navigate({
            search: (prev) => {
              const q2 = next.q ?? prev.q ?? "";
              const m2 = next.measure ?? prev.measure ?? "all";
              return {
                ...(q2.trim() ? { q: q2 } : {}),
                ...(m2 !== "all" ? { measure: m2 } : {}),
              };
            },
            replace: true,
            resetScroll: false,
          })
        }
      />
    </div>
  );
}
