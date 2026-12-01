export interface WordPressLoaderOptions {
  /** WordPress origin, e.g. WP_API_URL from site.config.ts. */
  apiUrl: string;
  /** Read-only Editor user (WP_READ_USER). With appPassword, posts are read with context=edit. */
  user?: string;
  /** Application password for `user` (WP_READ_APP_PASSWORD). */
  appPassword?: string;
  /** Main site URL (SITE_URL); used for canonical and to rewrite CMS links/JSON-LD URLs. */
  siteUrl?: string;
  /** Resolves %%sitename%% in Yoast titles. */
  siteName?: string;
  /** Absolute folder featured images are downloaded into. Omit to skip downloads. */
  imageDir?: string;
  perPage?: number;
  fetch?: typeof fetch;
}

export interface HeadTag {
  tag: "link" | "meta";
  attrs: Record<string, string>;
}

export interface Term {
  id: number;
  name: string;
  slug: string;
}

export interface FeaturedImage {
  src: string;
  alt: string;
  width: number | null;
  height: number | null;
  /** File name inside imageDir, when downloaded. */
  file?: string | null;
  /** Absolute path, when downloaded. */
  path?: string | null;
}

export interface BlogPost {
  id: number;
  slug: string;
  /** SEO title, at most 60 characters. */
  title: string;
  /** The post's own title (for the H1). */
  postTitle: string;
  description: string;
  excerpt: string;
  date: string;
  modified: string;
  /** Always on siteUrl; WordPress's canonical is never used. */
  canonical?: string;
  author?: string;
  categories: Term[];
  tags: Term[];
  featuredImage: FeaturedImage | null;
  /** Only <link>/<meta>; no canonical, no robots. */
  headTags: HeadTag[];
  headHtml: string;
  jsonLd: unknown;
  /** Safe to place inside <script type="application/ld+json">. */
  jsonLdScript: string | null;
  contentHtml: string;
}

export interface MapOptions {
  siteUrl?: string;
  apiUrl?: string;
  siteName?: string;
}

export const TITLE_MAX: 60;
export const DESCRIPTION_MAX: 160;

export function wordpressLoader(options: WordPressLoaderOptions): {
  name: string;
  load(context: any): Promise<void>;
};
export function fetchPosts(options: WordPressLoaderOptions & { logger?: any }): Promise<any[]>;
export function loadPosts(options: WordPressLoaderOptions & { logger?: any }): Promise<BlogPost[]>;
export function downloadImage(src: string, options: { imageDir: string; slug: string; fetch?: typeof fetch; headers?: Record<string, string>; logger?: any }): Promise<string | null>;

export function mapPost(post: any, options?: MapOptions): BlogPost;
export function mapTitle(post: any, options?: { siteName?: string }): string;
export function mapDescription(post: any): string;
export function mapJsonLd(post: any, options?: { cmsOrigin?: string; siteOrigin?: string }): unknown;
export function serializeJsonLd(value: unknown): string;
export function sanitizeHeadTags(html: string | undefined | null): HeadTag[];
export function headTagsToHtml(tags: HeadTag[]): string;
export function sanitizeContent(html: string | undefined | null, options?: { cmsOrigin?: string; siteOrigin?: string }): string;
export function featuredImageOf(post: any): FeaturedImage | null;
export function resolveYoastVars(template: string, vars?: { postTitle?: string; siteName?: string; excerpt?: string }): string;
export function capText(text: string, max: number, ellipsis?: string): string;
export function decodeEntities(s: string): string;
export function htmlToText(html: string): string;
