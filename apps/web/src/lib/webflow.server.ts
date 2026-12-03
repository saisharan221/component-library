// Headless Webflow CMS Data API v2 client for the native `/blog` pages, RSS feed, sitemap and
// Markdown negotiation. Zero dependencies and Web-standard only (`fetch`, `URL`, `Headers`), so it
// runs unchanged on Cloudflare Workers, in `vite dev` and under `bun test`.
//
// Reads published items from `https://api.webflow.com/v2/collections/{id}/items/live` using a
// read-only Site API token (`WEBFLOW_API_TOKEN` + `WEBFLOW_COLLECTION_ID`). Reuses the HTML
// sanitizer, Markdown converter, and reading-time helpers from `wordpress.server.ts`.

import type { SitemapEntry } from "./catalog.server.ts";
import {
  BLOG_SLUG_PATTERN,
  type BlogCategory,
  type BlogDetailData,
  type BlogImage,
  type BlogIndexData,
  type BlogPostDetail,
  type BlogPostSummary,
  type BlogTerm,
  decodeHtmlEntities,
  estimateReadingMinutes,
  htmlToMarkdown,
  sanitizeWordPressHtml,
  type WordPressClient,
} from "./wordpress.server.ts";

const WEBFLOW_API_BASE = "https://api.webflow.com/v2";
const CACHE_TTL_MS = 60_000;
const FETCH_TIMEOUT_MS = 8_000;
const DEFAULT_PER_PAGE = 12;
const MAX_PER_PAGE = 50;
const API_PAGE_LIMIT = 100;
const MAX_API_PAGES = 5;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface WebflowClientOptions {
  apiToken: string;
  collectionId: string;
  siteUrl: string;
  fetch?: FetchLike;
  now?: () => number;
  log?: (message: string) => void;
}

export interface WebflowImageField {
  url?: string;
  alt?: string | null;
  fileId?: string;
}

export interface WebflowCmsItem {
  id?: string;
  cmsLocaleId?: string | null;
  lastPublished?: string | null;
  lastUpdated?: string | null;
  createdOn?: string | null;
  isArchived?: boolean;
  isDraft?: boolean;
  fieldData?: Record<string, unknown>;
}

interface WebflowItemsResponse {
  items?: WebflowCmsItem[];
  pagination?: {
    limit?: number;
    offset?: number;
    total?: number;
  };
}

/** Deterministic positive 31-bit integer id from Webflow's hex item id. */
export function stableNumericId(raw: string): number {
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2_000_000_000 || 1;
}

/** Convert a display category label ("UI Benchmarks") into a URL-safe slug ("ui-benchmarks"). */
export function slugifyCategory(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function firstString(fields: Record<string, unknown>, keys: readonly string[]): string {
  for (const key of keys) {
    const val = fields[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return "";
}

function firstImage(fields: Record<string, unknown>, keys: readonly string[]): BlogImage | null {
  for (const key of keys) {
    const val = fields[key];
    if (typeof val === "string" && /^https?:\/\//i.test(val.trim())) {
      return { url: val.trim(), alt: "", width: null, height: null };
    }
    if (val && typeof val === "object") {
      const obj = val as WebflowImageField;
      if (typeof obj.url === "string" && /^https?:\/\//i.test(obj.url.trim())) {
        return {
          url: obj.url.trim(),
          alt: typeof obj.alt === "string" ? decodeHtmlEntities(obj.alt.trim()) : "",
          width: null,
          height: null,
        };
      }
    }
  }
  return null;
}

function normalizeIso(value: unknown, fallback?: unknown): string {
  for (const candidate of [value, fallback]) {
    if (typeof candidate === "string" && candidate.trim()) {
      const ms = Date.parse(candidate);
      if (!Number.isNaN(ms)) return new Date(ms).toISOString();
    }
  }
  return new Date(0).toISOString();
}

function plainTextExcerpt(html: string, maxChars = 220): string {
  const plain = decodeHtmlEntities(
    html
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
  if (plain.length <= maxChars) return plain;
  const cut = plain.slice(0, maxChars - 1);
  const at = cut.lastIndexOf(" ");
  return `${(at > maxChars * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,.;:·-]+$/, "")}…`;
}

function extractCategories(fields: Record<string, unknown>): BlogTerm[] {
  const raw = fields.category ?? fields.categories;
  const labels: string[] = [];
  if (typeof raw === "string" && raw.trim()) {
    for (const part of raw.split(",")) {
      const t = part.trim();
      if (t) labels.push(t);
    }
  } else if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (typeof entry === "string" && entry.trim()) labels.push(entry.trim());
    }
  }
  const seen = new Set<string>();
  const out: BlogTerm[] = [];
  for (const label of labels) {
    const slug = slugifyCategory(label);
    if (!slug || !BLOG_SLUG_PATTERN.test(slug) || seen.has(slug)) continue;
    seen.add(slug);
    out.push({ slug, name: decodeHtmlEntities(label) });
  }
  return out;
}

/** Map a raw Webflow CMS v2 item to a Kesai `BlogPostDetail`, or null if invalid/draft. */
export function mapWebflowItem(item: WebflowCmsItem, siteUrl: string): BlogPostDetail | null {
  if (!item || item.isArchived || item.isDraft) return null;
  const fields = item.fieldData ?? {};
  const slug = firstString(fields, ["slug"]).toLowerCase();
  if (!slug || !BLOG_SLUG_PATTERN.test(slug)) return null;

  const title = decodeHtmlEntities(firstString(fields, ["name", "title"]) || slug);
  const rawBody = firstString(fields, ["post-body", "body", "content", "rich-text", "article"]);
  const contentHtml = sanitizeWordPressHtml(rawBody, "", siteUrl);
  const contentMarkdown = htmlToMarkdown(contentHtml);

  const summaryRaw = firstString(fields, ["post-summary", "summary", "excerpt", "description"]);
  const excerpt = summaryRaw
    ? decodeHtmlEntities(
        summaryRaw
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim(),
      )
    : plainTextExcerpt(contentHtml);

  const authorName = firstString(fields, ["author", "author-name"]);
  const publishedAt = normalizeIso(
    fields["published-date"] ?? fields["publish-date"] ?? fields.date,
    item.lastPublished ?? item.createdOn,
  );
  const updatedAt = normalizeIso(item.lastUpdated ?? item.lastPublished, publishedAt);

  return {
    id: stableNumericId(item.id ?? slug),
    slug,
    title,
    excerpt,
    publishedAt,
    updatedAt,
    readingMinutes: estimateReadingMinutes(contentHtml || excerpt),
    author: authorName ? { name: decodeHtmlEntities(authorName), avatarUrl: null } : null,
    featuredImage: firstImage(fields, ["main-image", "featured-image", "thumbnail", "image"]),
    categories: extractCategories(fields),
    tags: [],
    contentHtml,
    contentMarkdown,
  };
}

function toSummary(detail: BlogPostDetail): BlogPostSummary {
  const { contentHtml: _h, contentMarkdown: _m, tags: _t, ...summary } = detail;
  return summary;
}

function buildCategories(posts: readonly BlogPostDetail[]): BlogCategory[] {
  const counts = new Map<string, { name: string; count: number }>();
  for (const post of posts) {
    for (const cat of post.categories) {
      const prev = counts.get(cat.slug);
      if (prev) prev.count += 1;
      else counts.set(cat.slug, { name: cat.name, count: 1 });
    }
  }
  return [...counts.entries()]
    .map(([slug, info]) => ({
      id: stableNumericId(`cat:${slug}`),
      slug,
      name: info.name,
      count: info.count,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function createWebflowClient(options: WebflowClientOptions): WordPressClient | null {
  const token = options.apiToken.trim();
  const collectionId = options.collectionId.trim();
  if (!token || !collectionId) return null;

  const siteUrl = options.siteUrl.replace(/\/+$/, "");
  const doFetch: FetchLike = options.fetch ?? ((input, init) => fetch(input, init));
  const now = options.now ?? Date.now;
  const log = options.log ?? ((message: string) => console.warn(message));

  let cachedAll: { expires: number; value: Promise<BlogPostDetail[]> } | null = null;

  async function fetchAllLive(): Promise<BlogPostDetail[]> {
    const collected: BlogPostDetail[] = [];
    for (let page = 0; page < MAX_API_PAGES; page++) {
      const offset = page * API_PAGE_LIMIT;
      const url = `${WEBFLOW_API_BASE}/collections/${encodeURIComponent(collectionId)}/items/live?limit=${API_PAGE_LIMIT}&offset=${offset}`;
      const res = await doFetch(url, {
        headers: {
          authorization: `Bearer ${token}`,
          accept: "application/json",
        },
        signal:
          typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
            ? AbortSignal.timeout(FETCH_TIMEOUT_MS)
            : undefined,
      });
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as WebflowItemsResponse;
      const batch = Array.isArray(data.items) ? data.items : [];
      for (const item of batch) {
        const mapped = mapWebflowItem(item, siteUrl);
        if (mapped) collected.push(mapped);
      }
      const total = data.pagination?.total ?? batch.length;
      if (batch.length < API_PAGE_LIMIT || offset + batch.length >= total) break;
    }
    collected.sort(
      (a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.slug.localeCompare(b.slug),
    );
    return collected;
  }

  function loadAll(): Promise<BlogPostDetail[]> {
    if (cachedAll && cachedAll.expires > now()) return cachedAll.value;
    const value = fetchAllLive();
    cachedAll = { expires: now() + CACHE_TTL_MS, value };
    value.catch(() => {
      if (cachedAll?.value === value) cachedAll = null;
    });
    return value;
  }

  function warn(what: string, error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    log(`[webflow] ${what} failed for collection ${collectionId}: ${detail}`);
  }

  async function listPosts(
    input: { page?: number; perPage?: number; category?: string } = {},
  ): Promise<BlogIndexData> {
    const page = Math.max(1, Math.floor(input.page ?? 1));
    const perPage = Math.min(
      MAX_PER_PAGE,
      Math.max(1, Math.floor(input.perPage ?? DEFAULT_PER_PAGE)),
    );
    const activeCategory = input.category?.trim().toLowerCase() || null;
    try {
      const all = await loadAll();
      const categories = buildCategories(all);
      const filtered = activeCategory
        ? all.filter((p) => p.categories.some((c) => c.slug === activeCategory))
        : all;
      const total = filtered.length;
      const totalPages = total > 0 ? Math.ceil(total / perPage) : 0;
      const start = (page - 1) * perPage;
      const posts = filtered.slice(start, start + perPage).map(toSummary);
      return {
        configured: true,
        cmsHost: "webflow.com",
        posts,
        total,
        totalPages,
        page,
        categories,
        activeCategory,
      };
    } catch (error) {
      warn("listPosts", error);
      return {
        configured: true,
        cmsHost: "webflow.com",
        posts: [],
        total: 0,
        totalPages: 0,
        page,
        categories: [],
        activeCategory,
        unavailable: true,
      };
    }
  }

  async function getPost(slug: string): Promise<BlogDetailData> {
    const clean = slug.trim().toLowerCase();
    if (!BLOG_SLUG_PATTERN.test(clean)) return { configured: true, post: null, related: [] };
    try {
      const all = await loadAll();
      const post = all.find((p) => p.slug === clean) ?? null;
      if (!post) return { configured: true, post: null, related: [] };
      const primaryCat = post.categories[0]?.slug;
      const others = all.filter((p) => p.slug !== post.slug);
      const sameCategory = primaryCat
        ? others.filter((p) => p.categories.some((c) => c.slug === primaryCat))
        : [];
      const rest = others.filter((p) => !sameCategory.includes(p));
      const related = [...sameCategory, ...rest].slice(0, 3).map(toSummary);
      return { configured: true, post, related };
    } catch (error) {
      warn(`getPost "${clean}"`, error);
      return { configured: true, post: null, related: [], unavailable: true };
    }
  }

  async function sitemapEntries(): Promise<SitemapEntry[]> {
    try {
      const all = await loadAll();
      const entries: SitemapEntry[] = all.map((p) => ({
        path: `/blog/${p.slug}`,
        lastmod: p.updatedAt || p.publishedAt,
      }));
      const newest = entries.reduce<string | null>(
        (max, e) => (e.lastmod && (!max || e.lastmod > max) ? e.lastmod : max),
        null,
      );
      return [{ path: "/blog", lastmod: newest }, ...entries];
    } catch (error) {
      warn("sitemap", error);
      return [{ path: "/blog", lastmod: null }];
    }
  }

  return {
    cmsOrigin: "https://api.webflow.com",
    cmsHost: "webflow.com",
    listPosts,
    getPost,
    sitemapEntries,
  };
}
