// JSON-LD helpers. Output is escaped so no value can close the <script> tag.
import { SITE_NAME, SITE_URL } from "../../../../site.config.ts";

export function jsonLdScript(data: Record<string, unknown>) {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

export const absolute = (path: string) => new URL(path, SITE_URL).toString();

export function breadcrumbs(items: [string, string][]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: absolute(path) })),
  };
}

export const websiteLd = () => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE_NAME,
  url: SITE_URL,
  potentialAction: { "@type": "SearchAction", target: `${SITE_URL}/libraries?q={search_term_string}`, "query-input": "required name=search_term_string" },
});
