// /design: the launch page for Kesai's design workflow on the MCP (get_design_playbook →
// find_references → real components → audit → check_design). Every number and list on it comes
// from the same sources agents get: the playbook (@cc/core/design-playbook), the approved /sites
// references, and the dated benchmark run in tools/design.
import { CHECK_COUNT } from "@cc/core/design-playbook";
import { createFileRoute } from "@tanstack/react-router";
import { Benchmark } from "../components/design/Benchmark.tsx";
import { Closing } from "../components/design/Closing.tsx";
import { DesignHero } from "../components/design/DesignHero.tsx";
import { PaletteDemo } from "../components/design/PaletteDemo.tsx";
import { References } from "../components/design/References.tsx";
import { SkillCompare } from "../components/design/SkillCompare.tsx";
import { Tells } from "../components/design/Tells.tsx";
import { Workflow } from "../components/design/Workflow.tsx";
import { breadcrumbJsonLd, jsonLdScript, seo } from "../lib/seo.ts";
import { site } from "../lib/site.ts";
import { fetchDesignPage } from "../lib/sites.functions.ts";

const TITLE = "Design from real products, not the model's defaults";
const DESCRIPTION = `Kesai's MCP gives Claude Code, Cursor and Codex a design workflow: real product screens as references, matched components, and ${CHECK_COUNT} checks on the rendered page for the tells of AI-generated UI. Free.`;

export const Route = createFileRoute("/design")({
  loader: () => fetchDesignPage(),
  head: () => ({
    ...seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: TITLE,
      description: DESCRIPTION,
      path: "/design",
      image: `${site.SITE_URL.replace(/\/+$/, "")}/og-design.png`,
      imageWidth: 1200,
      imageHeight: 630,
    }),
    scripts: [jsonLdScript(breadcrumbJsonLd(site.SITE_URL, [{ name: "Design", path: "/design" }]))],
  }),
  component: DesignPage,
});

function DesignPage() {
  const { byPattern, total, githubRepo } = Route.useLoaderData();
  return (
    <>
      <DesignHero checkCount={CHECK_COUNT} />
      <Benchmark githubRepo={githubRepo} />
      <PaletteDemo />
      <Workflow refs={byPattern.dashboard ?? []} />
      <Tells />
      <References byPattern={byPattern} total={total} />
      <SkillCompare total={total} />
      <Closing githubRepo={githubRepo} />
    </>
  );
}
