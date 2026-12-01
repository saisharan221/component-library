import { createFileRoute } from "@tanstack/react-router";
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
          `- [Libraries](${url("/libraries")}): directory of UI component libraries with licence, stars and framework`,
          "",
          "## Optional",
          "",
          `- [Sitemap](${url("/sitemap.xml")})`,
          "",
        ].join("\n");
        return new Response(body, {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
