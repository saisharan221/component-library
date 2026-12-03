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
  /** Pixel size of a custom `image`, when known (the default image is always 1200×630). */
  imageWidth?: number | null;
  imageHeight?: number | null;
  /** `og:type`; defaults to `website`. */
  type?: "website" | "article";
  /** Article metadata (`article:*`), used with `type: "article"`. */
  article?: {
    publishedTime?: string;
    modifiedTime?: string;
    author?: string | null;
    section?: string | null;
    tags?: string[];
  };
}

interface MetaTag {
  title?: string;
  name?: string;
  property?: string;
  content?: string;
}

/** Route `head()` helper: title, description, OpenGraph, Twitter card and canonical link. */
export function seo({
  siteUrl,
  siteName,
  title,
  description,
  path = "/",
  image,
  imageWidth,
  imageHeight,
  type = "website",
  article,
}: SeoInput) {
  const url = canonicalUrl(siteUrl, path);
  const fullTitle = title === siteName ? title : `${title} · ${siteName}`;
  const imageUrl = image ?? `${siteUrl.replace(/\/+$/, "")}/og.png`;
  const width = image ? imageWidth : 1200;
  const height = image ? imageHeight : 630;
  const meta: MetaTag[] = [
    { title: fullTitle },
    { property: "og:title", content: fullTitle },
    { property: "og:url", content: url },
    { property: "og:site_name", content: siteName },
    { property: "og:type", content: type },
    { property: "og:image", content: imageUrl },
    ...(width && height
      ? [
          { property: "og:image:width", content: String(width) },
          { property: "og:image:height", content: String(height) },
        ]
      : []),
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:image", content: imageUrl },
  ];
  if (description) {
    meta.push(
      { name: "description", content: description },
      { property: "og:description", content: description },
    );
  }
  if (type === "article" && article) {
    if (article.publishedTime) {
      meta.push({ property: "article:published_time", content: article.publishedTime });
    }
    if (article.modifiedTime) {
      meta.push({ property: "article:modified_time", content: article.modifiedTime });
    }
    if (article.author) meta.push({ property: "article:author", content: article.author });
    if (article.section) meta.push({ property: "article:section", content: article.section });
    for (const tag of article.tags ?? []) meta.push({ property: "article:tag", content: tag });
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

export interface BlogPostingInput {
  title: string;
  path: string;
  description?: string;
  image?: string | null;
  publishedAt: string;
  updatedAt: string;
  authorName?: string | null;
  section?: string | null;
  keywords?: string[];
  siteName: string;
}

/** schema.org `BlogPosting` for a `/blog/<slug>` article. */
export function blogPostingJsonLd(siteUrl: string, input: BlogPostingInput): JsonLd {
  const url = canonicalUrl(siteUrl, input.path);
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: input.title.slice(0, 110),
    url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    datePublished: input.publishedAt,
    dateModified: input.updatedAt,
    ...(input.description ? { description: input.description } : {}),
    ...(input.image ? { image: [input.image] } : {}),
    ...(input.authorName ? { author: { "@type": "Person", name: input.authorName } } : {}),
    ...(input.section ? { articleSection: input.section } : {}),
    ...(input.keywords?.length ? { keywords: input.keywords.join(", ") } : {}),
    publisher: {
      "@type": "Organization",
      name: input.siteName,
      url: canonicalUrl(siteUrl),
      logo: { "@type": "ImageObject", url: `${siteUrl.replace(/\/+$/, "")}/apple-touch-icon.png` },
    },
    isPartOf: {
      "@type": "Blog",
      name: `${input.siteName} Blog`,
      url: canonicalUrl(siteUrl, "/blog"),
    },
  };
}
