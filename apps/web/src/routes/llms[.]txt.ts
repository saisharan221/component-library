import { TELLS } from "@cc/core/design-playbook";
import { createFileRoute } from "@tanstack/react-router";
import { PUBLIC_CACHE_CONTROL } from "../lib/http-policy.ts";
import { canonicalUrl } from "../lib/seo.ts";
import { site } from "../lib/site.ts";

export const Route = createFileRoute("/llms.txt")({
  server: {
    handlers: {
      GET: () => {
        const url = (path: string) => canonicalUrl(site.SITE_URL, path);
        const body = [
          `# ${site.SITE_NAME}`,
          "",
          `> ${site.SITE_TAGLINE}`,
          "",
          `${site.SITE_NAME} is a searchable directory of open-source UI component libraries with live, side-by-side previews of the same component type across libraries.`,
          "",
          "## Pages",
          "",
          `- [Compare components](${url("/compare")}): pick a component type (e.g. date picker) and compare live previews across libraries`,
          `- [Components](${url("/components")}): every component type with live previews, grouped by kind`,
          `- [Libraries](${url("/libraries")}): directory of UI component libraries with licence, stars and framework`,
          `- [Sites](${url("/sites")}): real product UI (Grafana, GitLab, Plausible and more) taken apart; each part links to the closest installable components and what the product builds it with, with sources`,
          `- [Design workflow](${url("/design")}): the references-first design workflow agents get over MCP (\`get_design_playbook\` → \`find_references\` → real components → \`check_design\`), the tells it checks for, and a with/without benchmark`,
          `- [Tells of AI-generated UI](${url("/design/tells")}): all ${TELLS.length} tells (dot separators, accent stripes, icon tiles, eyebrows…), each with what it looks like, why it reads as generated, the fix, when it's fine, the \`check_design\` check that measures it, and a live example of the AI default and the fix`,
          `- [About](${url("/about")}): what ${site.SITE_NAME} is and who it is for`,
          `- [Methodology](${url("/about/methodology")}): how previews are installed, built, rendered and measured`,
          `- [Blog](${url("/blog")}): engineering and UI guides on open-source component libraries, bundle benchmarks and accessibility; every article is also available as Markdown with \`Accept: text/markdown\` ([RSS](${url("/blog/rss.xml")}))`,
          "",
          "## MCP",
          "",
          `- [Remote MCP server](${site.MCP_URL}): Streamable HTTP endpoint (free Clerk OAuth 2.1 sign-in) with tools to search, compare and fetch measured components with source and credit, plus \`get_site\`, \`find_components_like\` and \`find_references\` for real product UI, and \`get_design_playbook\` + \`check_design\`: a references-first design workflow that checks the rendered page for AI-slop tells and drift from the references' measured specs. Add it with \`claude mcp add --transport http kesai ${site.MCP_URL}\``,
          `- [Authentication guide](${url("/auth.md")}): OAuth 2.1 discovery and MCP sign-in details`,
          "",
          "## Optional",
          "",
          `- [Sitemap](${url("/sitemap.xml")})`,
          "",
        ].join("\n");
        return new Response(body, {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": PUBLIC_CACHE_CONTROL,
          },
        });
      },
    },
  },
});
