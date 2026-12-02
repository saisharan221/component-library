type JsonLd = Record<string, unknown>;

export function encodePathSegment(segment: string): string {
  return encodeURIComponent(segment);
}

export function encodeSplatPath(splat: string): string {
  return splat
    .split("/")
    .filter((segment) => segment.length > 0)
    .map(encodeURIComponent)
    .join("/");
}

export function canonicalUrl(siteUrl: string, path = "/"): string {
  const base = siteUrl.replace(/\/+$/, "");
  const clean = `/${path.replace(/^\/+/, "")}`.replace(/\/+$/, "") || "/";
  return clean === "/" ? `${base}/` : `${base}${clean}`;
}

export interface SeoInput {
  siteUrl: string;
  siteName: string;
  title: string;
  description?: string;
  path?: string;
  /** Absolute share image. Defaults to `/og.png` on the site origin (1200×630). */
  image?: string;
}

/** Route `head()` helper: title, description, OpenGraph, Twitter card and canonical link. */
export function seo({ siteUrl, siteName, title, description, path = "/", image }: SeoInput) {
  const url = canonicalUrl(siteUrl, path);
  const fullTitle = title === siteName ? title : `${title} · ${siteName}`;
  const imageUrl = image ?? `${siteUrl.replace(/\/+$/, "")}/og.png`;
  const meta = [
    { title: fullTitle },
    { property: "og:title", content: fullTitle },
    { property: "og:url", content: url },
    { property: "og:site_name", content: siteName },
    { property: "og:type", content: "website" },
    { property: "og:image", content: imageUrl },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:image", content: imageUrl },
  ];
  if (description) {
    meta.push(
      { name: "description", content: description },
      { property: "og:description", content: description },
    );
  }
  return { meta, links: [{ rel: "canonical", href: url }] };
}

/** Serialise JSON-LD for a `<script type="application/ld+json">` tag (escapes `</script>`). */
export function jsonLdScript(data: JsonLd | JsonLd[]) {
  return {
    type: "application/ld+json",
    children: JSON.stringify(data).replace(/</g, "\\u003c"),
  };
}

export function webSiteJsonLd(siteUrl: string, siteName: string, description?: string): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: siteName,
    url: canonicalUrl(siteUrl),
    ...(description ? { description } : {}),
  };
}

export function breadcrumbJsonLd(
  siteUrl: string,
  crumbs: Array<{ name: string; path: string }>,
): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: canonicalUrl(siteUrl, crumb.path),
    })),
  };
}

export function itemListJsonLd(
  siteUrl: string,
  name: string,
  items: Array<{ name: string; path: string }>,
): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      url: canonicalUrl(siteUrl, item.path),
    })),
  };
}

export function faqPageJsonLd(items: ReadonlyArray<{ q: string; a: string }>): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

export interface SourceCodeInput {
  name: string;
  path: string;
  description?: string;
  codeRepository?: string;
  license?: string;
  programmingLanguage?: string;
  author?: string;
}

export function softwareSourceCodeJsonLd(siteUrl: string, input: SourceCodeInput): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareSourceCode",
    name: input.name,
    url: canonicalUrl(siteUrl, input.path),
    programmingLanguage: input.programmingLanguage ?? "TypeScript",
    ...(input.description ? { description: input.description } : {}),
    ...(input.codeRepository ? { codeRepository: input.codeRepository } : {}),
    ...(input.license ? { license: input.license } : {}),
    ...(input.author ? { author: { "@type": "Person", name: input.author } } : {}),
  };
}
