// Headless WordPress.com client for the native `/blog` pages, RSS feed, sitemap and Markdown
// negotiation. Zero dependencies and Web-standard only (`fetch`, `URL`, `Headers`), so it runs
// unchanged on Cloudflare Workers, in `vite dev` and under `bun test`.
//
// Content comes from WordPress.com's public REST API v2 (`public-api.wordpress.com/wp/v2/sites/
// <host>`), which serves published posts for every plan without plugins or auth. A custom domain
// that is not on WordPress.com falls back to the site's own `/wp-json/wp/v2`. Every public function
// degrades gracefully: with no `CMS_ORIGIN`, or with WordPress unreachable, it returns empty data
// (and logs one concise warning) instead of throwing.

import type { SitemapEntry } from "./catalog.server.ts";
import { serverEnv } from "./env.server.ts";
import { site } from "./site.ts";
import { createWebflowClient } from "./webflow.server.ts";

// ---------------------------------------------------------------------------------------------
// Shapes returned to routes (all JSON-serialisable).

export interface BlogCategory {
  id: number;
  slug: string;
  name: string;
  count: number;
}

export interface BlogAuthor {
  name: string;
  avatarUrl: string | null;
}

export interface BlogImage {
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
}

export interface BlogTerm {
  slug: string;
  name: string;
}

export interface BlogPostSummary {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  publishedAt: string;
  updatedAt: string;
  readingMinutes: number;
  author: BlogAuthor | null;
  featuredImage: BlogImage | null;
  categories: BlogTerm[];
}

export interface BlogPostDetail extends BlogPostSummary {
  /** Sanitized HTML, safe for `dangerouslySetInnerHTML` inside `.wp-prose`. */
  contentHtml: string;
  /** The same article as clean Markdown, for `Accept: text/markdown`. */
  contentMarkdown: string;
  tags: BlogTerm[];
}

export interface BlogIndexData {
  configured: boolean;
  cmsHost: string | null;
  posts: BlogPostSummary[];
  total: number;
  totalPages: number;
  page: number;
  categories: BlogCategory[];
  activeCategory: string | null;
  /** True when WordPress could not be reached (the page shows a retry state, not "no posts"). */
  unavailable?: boolean;
}

export interface BlogDetailData {
  configured: boolean;
  post: BlogPostDetail | null;
  related: BlogPostSummary[];
  /** True when WordPress could not be reached (distinguishes an outage from a missing post). */
  unavailable?: boolean;
}

/** Valid `/blog/<slug>` segment. Posts with other slugs are skipped so no card links to a 404. */
export const BLOG_SLUG_PATTERN = /^[a-z0-9-]+$/i;

// ---------------------------------------------------------------------------------------------
// Endpoint resolution.

const PUBLIC_API = "https://public-api.wordpress.com/wp/v2/sites";

export interface WpApiBase {
  /** First endpoint to try. */
  primary: string;
  /** Self-hosted / Business endpoint to try when `primary` is not OK (custom domains only). */
  fallback: string | null;
}

function parseHttpUrl(value: string | null | undefined): URL | null {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

function isWordPressComHost(hostname: string): boolean {
  return hostname.endsWith(".wordpress.com");
}

/**
 * REST API v2 base for a `CMS_ORIGIN`. `*.wordpress.com` sites go straight to WordPress.com's public
 * API; custom domains try it first (WordPress.com custom domains) and fall back to the origin's own
 * `/wp-json/wp/v2` (self-hosted, or Business plans with a custom domain not mapped on WP.com).
 */
export function wpApiBase(cmsOrigin: string | null | undefined): WpApiBase | null {
  const url = parseHttpUrl(cmsOrigin);
  if (!url) return null;
  const hostname = url.hostname.toLowerCase();
  const primary = `${PUBLIC_API}/${encodeURIComponent(hostname)}`;
  if (isWordPressComHost(hostname)) return { primary, fallback: null };
  const subdir = url.pathname.replace(/\/+$/, "");
  return { primary, fallback: `${url.origin}${subdir}/wp-json/wp/v2` };
}

// ---------------------------------------------------------------------------------------------
// HTML entities.

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
  mdash: "\u2014",
  ndash: "\u2013",
  hellip: "\u2026",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201c",
  rdquo: "\u201d",
  sbquo: "\u201a",
  bdquo: "\u201e",
  laquo: "\u00ab",
  raquo: "\u00bb",
  bull: "\u2022",
  middot: "\u00b7",
  copy: "\u00a9",
  reg: "\u00ae",
  trade: "\u2122",
  times: "\u00d7",
  deg: "\u00b0",
  rarr: "\u2192",
  larr: "\u2190",
  harr: "\u2194",
  uarr: "\u2191",
  darr: "\u2193",
  euro: "\u20ac",
  pound: "\u00a3",
  cent: "\u00a2",
  sect: "\u00a7",
  para: "\u00b6",
  thinsp: "\u2009",
  ensp: "\u2002",
  emsp: "\u2003",
  zwj: "\u200d",
  zwnj: "\u200c",
  shy: "\u00ad",
};

/** Decode named and numeric HTML entities (`&amp;`, `&#8217;`, `&#x2019;`) in one pass. */
export function decodeHtmlEntities(text: string): string {
  if (!text?.includes("&")) return text ?? "";
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (match, body: string) => {
    if (body[0] === "#") {
      const code =
        body[1] === "x" || body[1] === "X"
          ? Number.parseInt(body.slice(2), 16)
          : Number.parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return match;
      if (code >= 0xd800 && code <= 0xdfff) return match;
      return String.fromCodePoint(code);
    }
    return NAMED_ENTITIES[body] ?? NAMED_ENTITIES[body.toLowerCase()] ?? match;
  });
}

function escapeHtmlText(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

/** Plain text from an HTML fragment: tags removed, entities decoded, whitespace collapsed. */
export function htmlToText(html: string): string {
  const withoutBodies = html.replace(
    /<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
    " ",
  );
  return decodeHtmlEntities(withoutBodies.replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]*>/g, " "))
    .replace(/[\s\u00a0]+/g, " ")
    .trim();
}

/** `Math.max(1, round(words / 220))`: a calm reading pace for technical prose. */
export function estimateReadingMinutes(html: string): number {
  const text = htmlToText(html ?? "");
  const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
  return Math.max(1, Math.round(words / 220));
}

// ---------------------------------------------------------------------------------------------
// Tokenizer shared by the sanitizer and the Markdown converter. It never evaluates anything: tags
// are re-serialised from parsed names and attributes, so malformed input cannot smuggle markup.

type Token =
  | { kind: "text"; text: string }
  | {
      kind: "open";
      name: string;
      attrs: Array<[string, string]>;
      selfClosing: boolean;
    }
  | { kind: "close"; name: string };

const TAG_RE =
  /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<![^>]*>|<\?[^>]*>|<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?|\s*\/(?!>))*)\s*(\/?)>/g;
const ATTR_NAME_RE = /^[a-z_:][a-z0-9_:.-]*$/;
const ATTR_RE = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/** Elements whose content is raw text: the tokenizer skips straight to the closing tag. */
const RAW_TEXT = new Set([
  "script",
  "style",
  "textarea",
  "title",
  "xmp",
  "iframe",
  "noembed",
  "noframes",
  "noscript",
  "plaintext",
]);

function tokenize(html: string): Token[] {
  const tokens: Token[] = [];
  let last = 0;
  TAG_RE.lastIndex = 0;
  for (let match = TAG_RE.exec(html); match; match = TAG_RE.exec(html)) {
    if (match.index > last) tokens.push({ kind: "text", text: html.slice(last, match.index) });
    last = TAG_RE.lastIndex;
    const [, slash, rawName, rawAttrs, selfClose] = match;
    if (!rawName) continue; // comment, doctype, CDATA, processing instruction: dropped
    const name = rawName.toLowerCase();
    if (slash) {
      tokens.push({ kind: "close", name });
      continue;
    }
    const attrs: Array<[string, string]> = [];
    ATTR_RE.lastIndex = 0;
    for (let a = ATTR_RE.exec(rawAttrs ?? ""); a; a = ATTR_RE.exec(rawAttrs ?? "")) {
      const attrName = a[1]?.toLowerCase();
      if (!attrName || !ATTR_NAME_RE.test(attrName)) continue;
      attrs.push([attrName, decodeHtmlEntities(a[2] ?? a[3] ?? a[4] ?? "")]);
    }
    tokens.push({ kind: "open", name, attrs, selfClosing: Boolean(selfClose) });
    if (RAW_TEXT.has(name)) {
      // Raw text runs to the matching close tag (or the end of input), even after `<script/>`:
      // browsers ignore that slash on HTML elements, so the sanitizer must too.
      const closeRe = new RegExp(`</${name}\\s*>`, "ig");
      closeRe.lastIndex = last;
      const close = closeRe.exec(html);
      const end = close ? close.index : html.length;
      if (end > last) tokens.push({ kind: "text", text: html.slice(last, end) });
      if (close) tokens.push({ kind: "close", name });
      last = close ? closeRe.lastIndex : html.length;
      TAG_RE.lastIndex = last;
    }
  }
  if (last < html.length) tokens.push({ kind: "text", text: html.slice(last) });
  return tokens;
}

const VOID_ELEMENTS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr",
  "param",
  "keygen",
]);

// ---------------------------------------------------------------------------------------------
// Sanitizer.

/** Dropped together with everything inside them. */
const DROP_WITH_BODY = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "form",
  "input",
  "textarea",
  "button",
  "select",
  "option",
  "optgroup",
  "datalist",
  "meta",
  "link",
  "base",
  "title",
  "frame",
  "frameset",
  "applet",
  "portal",
  "noscript",
  "noembed",
  "noframes",
  "xmp",
  "plaintext",
  "template",
  "svg",
  "math",
  "head",
]);

/** Structural wrappers that are unwrapped (content kept, tag dropped). */
const UNWRAP = new Set(["html", "body"]);

const URL_ATTRS = new Set([
  "href",
  "src",
  "xlink:href",
  "action",
  "formaction",
  "poster",
  "background",
  "cite",
  "longdesc",
  "data",
  "lowsrc",
  "dynsrc",
  "ping",
]);

const SAFE_DATA_IMAGE = /^data:image\/(?:png|gif|jpe?g|webp|avif);base64,[a-z0-9+/=\s]+$/i;

/**
 * Returns the URL to keep, or null when it must be dropped (`javascript:`, `vbscript:`,
 * `data:text/html`, unknown schemes). Control characters and whitespace that browsers ignore
 * inside a scheme (`java\tscript:`) are removed before the check.
 */
function safeUrl(raw: string, allowDataImage: boolean): string | null {
  const value = raw.trim();
  // biome-ignore lint/suspicious/noControlCharactersInRegex: strip what browsers strip
  const probe = value.replace(/[\u0000-\u0020\u007f-\u009f]+/g, "").toLowerCase();
  if (!probe) return value;
  const scheme = /^([a-z][a-z0-9+.-]*):/.exec(probe)?.[1];
  if (!scheme) return value; // relative, #fragment, //protocol-relative
  if (scheme === "http" || scheme === "https" || scheme === "mailto" || scheme === "tel") {
    return value;
  }
  if (scheme === "data" && allowDataImage && SAFE_DATA_IMAGE.test(value)) return value;
  return null;
}

function hostMatches(a: string, b: string): boolean {
  const strip = (h: string) => h.toLowerCase().replace(/^www\./, "");
  return strip(a) === strip(b);
}

/** WordPress permalink segments that are archives, not posts. */
const NON_POST_SEGMENTS = new Set([
  "author",
  "tag",
  "page",
  "feed",
  "wp-content",
  "wp-admin",
  "wp-includes",
  "wp-json",
  "wp-login.php",
  "comments",
  "search",
  "about",
  "contact",
]);

/**
 * Maps a URL on the CMS host to its `kesai.dev/blog` equivalent, or null when it should stay as is.
 * Posts (`/2026/12/my-post/`, `/2026/12/03/my-post/`, `/my-post/`) go to `/blog/<slug>`, category
 * archives (`/category/<slug>/`) to `/blog?category=<slug>`, and the front page to `/blog`.
 */
export function rewriteCmsUrl(href: string, cmsOrigin: string, siteUrl: string): string | null {
  const cms = parseHttpUrl(cmsOrigin);
  if (!cms) return null;
  let url: URL;
  try {
    url = new URL(href, `${cms.origin}/`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!hostMatches(url.hostname, cms.hostname)) return null;
  const base = siteUrl.replace(/\/+$/, "");
  const segments = url.pathname.split("/").filter(Boolean);
  const hash = url.hash;
  if (segments.length === 0 || (segments.length === 1 && segments[0] === "blog")) {
    return `${base}/blog${hash}`;
  }
  const first = segments[0]?.toLowerCase() ?? "";
  if (first === "category" && segments[1] && BLOG_SLUG_PATTERN.test(segments.at(-1) ?? "")) {
    return `${base}/blog?category=${encodeURIComponent(segments.at(-1) ?? "")}`;
  }
  if (NON_POST_SEGMENTS.has(first) || url.search.includes("p=")) return null;
  // Date permalinks: /YYYY/MM/<slug>/ or /YYYY/MM/DD/<slug>/.
  const dated = segments.slice(0, -1).every((s) => /^\d{2,4}$/.test(s));
  const slug = segments.at(-1) ?? "";
  if ((segments.length === 1 || (dated && segments.length <= 4)) && BLOG_SLUG_PATTERN.test(slug)) {
    if (/^\d+$/.test(slug)) return null; // a bare year/month archive
    return `${base}/blog/${slug.toLowerCase()}${hash}`;
  }
  return null;
}

/** Absolute URL for a root-relative or relative reference inside CMS content. */
function absolutize(value: string, cmsOrigin: string): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith("#")) return value;
  try {
    return new URL(value, `${cmsOrigin.replace(/\/+$/, "")}/`).toString();
  } catch {
    return value;
  }
}

function sanitizeSrcset(value: string, cmsOrigin: string): string | null {
  const parts = value
    .split(/,(?=\s*\S)/)
    .map((candidate) => candidate.trim())
    .filter(Boolean)
    .map((candidate) => {
      const [url = "", ...descriptor] = candidate.split(/\s+/);
      const safe = safeUrl(url, false);
      return safe ? [absolutize(safe, cmsOrigin), ...descriptor].join(" ") : null;
    });
  if (parts.some((p) => p === null)) return null;
  return parts.join(", ");
}

const UNSAFE_STYLE = /expression\s*\(|javascript:|vbscript:|-moz-binding|behavior\s*:|@import/i;

function isExternal(href: string, siteUrl: string): boolean {
  try {
    const url = new URL(href);
    const site = new URL(siteUrl);
    return url.origin !== site.origin;
  } catch {
    return false;
  }
}

/**
 * Sanitize WordPress post HTML for rendering on kesai.dev.
 *
 * Drops scripts, styles, frames, plugins, forms and document-level tags with their bodies; removes
 * `on*` handlers and `srcdoc`; drops `javascript:` / `vbscript:` / `data:text/html` URLs; rewrites
 * links into the CMS (`kesai.wordpress.com/2026/12/my-post/`) to `kesai.dev/blog/my-post`; lazy-loads
 * images; and adds `rel="noopener noreferrer"` to external `target="_blank"` links. Embedded iframes
 * with an http(s) source become a plain link so readers can still reach the media.
 */
export function sanitizeWordPressHtml(html: string, cmsOrigin: string, siteUrl: string): string {
  if (!html) return "";
  const out: string[] = [];
  const tokens = tokenize(html);
  let skipDepth = 0;
  let skipName = "";
  for (const token of tokens) {
    if (skipDepth > 0) {
      if (token.kind === "open" && token.name === skipName && !token.selfClosing) skipDepth++;
      else if (token.kind === "close" && token.name === skipName) skipDepth--;
      continue;
    }
    if (token.kind === "text") {
      // Text is kept as the CMS encoded it, except that a stray `<` can never open a tag.
      out.push(token.text.replace(/</g, "&lt;").replace(/>/g, "&gt;"));
      continue;
    }
    if (token.kind === "close") {
      if (DROP_WITH_BODY.has(token.name) || UNWRAP.has(token.name)) continue;
      if (VOID_ELEMENTS.has(token.name)) continue;
      out.push(`</${token.name}>`);
      continue;
    }
    if (DROP_WITH_BODY.has(token.name)) {
      if (token.name === "iframe") {
        const src = token.attrs.find(([n]) => n === "src")?.[1] ?? "";
        const safe = safeUrl(src, false);
        if (safe && /^https?:\/\//i.test(safe)) {
          const href = embedPageUrl(safe);
          out.push(
            `<a class="wp-embed-link" href="${escapeAttribute(href)}" target="_blank" rel="noopener noreferrer">${escapeHtmlText(embedLabel(safe))}</a>`,
          );
        }
      }
      // Skip the body too. Raw-text bodies (script, style, iframe…) arrive as one text token plus
      // the close tag. Only foreign elements honour a self-closing slash (`<svg/>`).
      const selfClosed = token.selfClosing && (token.name === "svg" || token.name === "math");
      if (!VOID_ELEMENTS.has(token.name) && !selfClosed) {
        skipDepth = 1;
        skipName = token.name;
      }
      continue;
    }
    if (UNWRAP.has(token.name)) continue;

    const attrs: Array<[string, string]> = [];
    for (const [name, value] of token.attrs) {
      if (name.startsWith("on") || name === "srcdoc" || name === "formaction") continue;
      if (name === "style") {
        if (!UNSAFE_STYLE.test(value)) attrs.push([name, value]);
        continue;
      }
      if (name === "srcset") {
        const safe = sanitizeSrcset(value, cmsOrigin);
        if (safe) attrs.push([name, safe]);
        continue;
      }
      if (URL_ATTRS.has(name)) {
        const safe = safeUrl(value, token.name === "img" && name === "src");
        if (safe === null) continue;
        let next = absolutize(safe, cmsOrigin);
        if (name === "href" && token.name === "a") {
          next = rewriteCmsUrl(next, cmsOrigin, siteUrl) ?? next;
        }
        attrs.push([name, next]);
        continue;
      }
      attrs.push([name, value]);
    }

    if (token.name === "img") {
      if (!attrs.some(([n]) => n === "loading")) attrs.push(["loading", "lazy"]);
      if (!attrs.some(([n]) => n === "decoding")) attrs.push(["decoding", "async"]);
    }
    if (token.name === "a") {
      const href = attrs.find(([n]) => n === "href")?.[1];
      const target = attrs.find(([n]) => n === "target")?.[1];
      if (href && target === "_blank" && isExternal(href, siteUrl)) {
        const relIndex = attrs.findIndex(([n]) => n === "rel");
        const rel = new Set((attrs[relIndex]?.[1] ?? "").split(/\s+/).filter(Boolean));
        rel.add("noopener");
        rel.add("noreferrer");
        const value = [...rel].join(" ");
        if (relIndex >= 0) attrs[relIndex] = ["rel", value];
        else attrs.push(["rel", value]);
      }
    }

    const serialized = attrs
      .map(([name, value]) =>
        // Attribute names come from the tokenizer's restricted pattern; values are re-escaped.
        value === "" && !URL_ATTRS.has(name) && name !== "alt"
          ? ` ${name}`
          : ` ${name}="${escapeAttribute(value)}"`,
      )
      .join("");
    const isVoid = VOID_ELEMENTS.has(token.name);
    out.push(`<${token.name}${serialized}${isVoid ? " /" : ""}>`);
  }
  return out.join("");
}

/** The watch page for a player URL (`youtube.com/embed/<id>` → `youtube.com/watch?v=<id>`). */
export function embedPageUrl(src: string): string {
  try {
    const url = new URL(src);
    const host = url.hostname.replace(/^www\./, "");
    const youtube = /^\/embed\/([\w-]{6,})/.exec(url.pathname);
    if (/^youtube(-nocookie)?\.com$/.test(host) && youtube?.[1]) {
      const start = url.searchParams.get("start");
      const watch = new URL("https://www.youtube.com/watch");
      watch.searchParams.set("v", youtube[1]);
      if (start && /^\d+$/.test(start)) watch.searchParams.set("t", `${start}s`);
      return watch.toString();
    }
    const vimeo = /^\/video\/(\d+)/.exec(url.pathname);
    if (host === "player.vimeo.com" && vimeo?.[1]) return `https://vimeo.com/${vimeo[1]}`;
    return src;
  } catch {
    return src;
  }
}

function embedLabel(src: string): string {
  try {
    const host = new URL(src).hostname.replace(/^www\./, "");
    if (/youtube(-nocookie)?\.com$|youtu\.be$/.test(host)) return "Watch on YouTube";
    if (/vimeo\.com$/.test(host)) return "Watch on Vimeo";
    if (/codepen\.io$/.test(host)) return "Open on CodePen";
    return `Open embedded content (${host})`;
  } catch {
    return "Open embedded content";
  }
}

// ---------------------------------------------------------------------------------------------
// HTML → Markdown.

interface MdElement {
  tag: string;
  attrs: Map<string, string>;
  children: MdNode[];
}
type MdNode = MdElement | string;

const BLOCK_TAGS = new Set([
  "p",
  "div",
  "section",
  "article",
  "header",
  "footer",
  "aside",
  "main",
  "nav",
  "figure",
  "figcaption",
  "blockquote",
  "pre",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "hr",
  "dl",
  "dt",
  "dd",
  "details",
  "summary",
]);

/** Opening one of these closes an open `<p>` (as the HTML parser does). */
const CLOSES_P = new Set([...BLOCK_TAGS].filter((t) => t !== "li" && t !== "figcaption"));

function buildTree(html: string): MdElement {
  const root: MdElement = { tag: "#root", attrs: new Map(), children: [] };
  const stack: MdElement[] = [root];
  const top = () => stack[stack.length - 1] ?? root;
  for (const token of tokenize(html)) {
    if (token.kind === "text") {
      top().children.push(decodeHtmlEntities(token.text));
      continue;
    }
    if (token.kind === "close") {
      const index = stack.map((el) => el.tag).lastIndexOf(token.name);
      if (index > 0) stack.length = index;
      continue;
    }
    if (token.name === "p" || CLOSES_P.has(token.name)) {
      if (top().tag === "p") stack.pop();
    }
    if (token.name === "li") {
      const listIndex = Math.max(
        stack.map((el) => el.tag).lastIndexOf("ul"),
        stack.map((el) => el.tag).lastIndexOf("ol"),
      );
      const liIndex = stack.map((el) => el.tag).lastIndexOf("li");
      if (liIndex > listIndex && liIndex > 0) stack.length = liIndex;
    }
    const element: MdElement = { tag: token.name, attrs: new Map(token.attrs), children: [] };
    top().children.push(element);
    if (!VOID_ELEMENTS.has(token.name) && !token.selfClosing) stack.push(element);
  }
  return root;
}

function textOf(node: MdNode): string {
  if (typeof node === "string") return node;
  if (node.tag === "br") return "\n";
  return node.children.map(textOf).join("");
}

function escapeMdLabel(text: string): string {
  return text.replace(/([[\]])/g, "\\$1");
}

function mdUrl(url: string): string {
  return url.replace(/[ ()<>]/g, (c) => encodeURIComponent(c));
}

function renderInline(nodes: MdNode[]): string {
  let out = "";
  for (const node of nodes) {
    if (typeof node === "string") {
      out += node.replace(/[\s\u00a0]+/g, (ws) => (ws.includes("\u00a0") ? "\u00a0" : " "));
      continue;
    }
    const inner = () => renderInline(node.children);
    switch (node.tag) {
      case "strong":
      case "b": {
        const text = inner().trim();
        out += text ? `**${text}**` : "";
        break;
      }
      case "em":
      case "i":
      case "cite": {
        const text = inner().trim();
        out += text ? `_${text}_` : "";
        break;
      }
      case "del":
      case "s":
      case "strike": {
        const text = inner().trim();
        out += text ? `~~${text}~~` : "";
        break;
      }
      case "code":
      case "kbd":
      case "samp": {
        const text = textOf(node).replace(/\s+/g, " ");
        if (!text.trim()) break;
        const fence = text.includes("`") ? "``" : "`";
        out += `${fence}${text}${fence}`;
        break;
      }
      case "a": {
        const text = inner().trim();
        const href = node.attrs.get("href");
        if (!href) out += text;
        else if (!text) out += `<${href}>`;
        else out += `[${escapeMdLabel(text)}](${mdUrl(href)})`;
        break;
      }
      case "img": {
        const src = node.attrs.get("src");
        if (src) out += `![${escapeMdLabel(node.attrs.get("alt") ?? "")}](${mdUrl(src)})`;
        break;
      }
      case "br":
        out += "\n";
        break;
      case "sup":
        out += `^${inner()}`;
        break;
      default:
        if (BLOCK_TAGS.has(node.tag)) out += ` ${renderBlocks(node.children).trim()} `;
        else out += inner();
    }
  }
  return out;
}

/** Collapses spaces; a remaining newline came from `<br>` and becomes a Markdown hard break. */
function cleanInline(text: string): string {
  return text
    .trim()
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("  \n");
}

function prefixLines(text: string, first: string, rest: string): string {
  return text
    .split("\n")
    .map((line, i) => (i === 0 ? first : line ? rest : rest.trimEnd()) + line)
    .join("\n");
}

function codeLanguage(pre: MdElement): string {
  const fromClass = (cls: string | undefined) =>
    /(?:^|\s)(?:language|lang)-([\w+#-]+)/.exec(cls ?? "")?.[1] ?? "";
  const code = pre.children.find((c): c is MdElement => typeof c !== "string" && c.tag === "code");
  return (
    fromClass(pre.attrs.get("class")) ||
    fromClass(code?.attrs.get("class")) ||
    pre.attrs.get("data-lang") ||
    code?.attrs.get("data-lang") ||
    pre.attrs.get("lang") ||
    ""
  ).toLowerCase();
}

function renderList(list: MdElement, depth: number): string {
  const ordered = list.tag === "ol";
  const start = Number.parseInt(list.attrs.get("start") ?? "1", 10) || 1;
  const items = list.children.filter(
    (c): c is MdElement => typeof c !== "string" && c.tag === "li",
  );
  return items
    .map((item, index) => {
      const marker = ordered ? `${start + index}. ` : "- ";
      // Tight list: an item's paragraphs and nested lists sit on consecutive lines.
      const body = renderBlocks(item.children, depth + 1, "\n").trim();
      return prefixLines(body, marker, " ".repeat(marker.length));
    })
    .join("\n");
}

function renderTable(table: MdElement): string {
  const rows: Array<{ cells: string[]; head: boolean }> = [];
  const visit = (el: MdElement, inHead: boolean) => {
    for (const child of el.children) {
      if (typeof child === "string" || child.tag === "caption") continue;
      if (child.tag !== "tr") {
        visit(child, inHead || child.tag === "thead");
        continue;
      }
      const cells = child.children.filter(
        (c): c is MdElement => typeof c !== "string" && (c.tag === "td" || c.tag === "th"),
      );
      rows.push({
        cells: cells.map((c) =>
          cleanInline(renderInline(c.children))
            .replace(/\s*\n\s*/g, " ")
            .replace(/\|/g, "\\|"),
        ),
        head: inHead || (cells.length > 0 && cells.every((c) => c.tag === "th")),
      });
    }
  };
  visit(table, false);
  if (rows.length === 0) return "";
  const width = Math.max(1, ...rows.map((r) => r.cells.length));
  const pad = (cells: string[]) => [...cells, ...Array<string>(width - cells.length).fill("")];
  const hasHead = rows[0]?.head === true;
  const head = hasHead ? pad(rows[0]?.cells ?? []) : Array<string>(width).fill("");
  const body = hasHead ? rows.slice(1) : rows;
  return [
    `| ${head.join(" | ")} |`,
    `| ${Array<string>(width).fill("---").join(" | ")} |`,
    ...body.map((r) => `| ${pad(r.cells).join(" | ")} |`),
  ].join("\n");
}

function renderBlocks(nodes: MdNode[], depth = 0, separator = "\n\n"): string {
  const blocks: string[] = [];
  let inline: MdNode[] = [];
  const flush = () => {
    const text = cleanInline(renderInline(inline));
    if (text) blocks.push(text);
    inline = [];
  };
  for (const node of nodes) {
    if (typeof node === "string" || !BLOCK_TAGS.has(node.tag)) {
      inline.push(node);
      continue;
    }
    flush();
    switch (node.tag) {
      case "h1":
      case "h2":
      case "h3":
      case "h4":
      case "h5":
      case "h6": {
        const level = Math.min(4, Number(node.tag[1]));
        const text = cleanInline(renderInline(node.children)).replace(/\n+/g, " ");
        if (text) blocks.push(`${"#".repeat(level)} ${text}`);
        break;
      }
      case "pre": {
        const code = textOf(node).replace(/^\n/, "").replace(/\s+$/, "");
        const fence = code.includes("```") ? "````" : "```";
        blocks.push(`${fence}${codeLanguage(node)}\n${code}\n${fence}`);
        break;
      }
      case "blockquote": {
        const inner = renderBlocks(node.children, depth).trim();
        if (inner) blocks.push(prefixLines(inner, "> ", "> "));
        break;
      }
      case "ul":
      case "ol": {
        const list = renderList(node, depth);
        if (list) blocks.push(list);
        break;
      }
      case "hr":
        blocks.push("---");
        break;
      case "table": {
        const table = renderTable(node);
        if (table) blocks.push(table);
        break;
      }
      case "figcaption": {
        const text = cleanInline(renderInline(node.children));
        if (text) blocks.push(`_${text}_`);
        break;
      }
      default: {
        const inner = renderBlocks(node.children, depth).trim();
        if (inner) blocks.push(inner);
      }
    }
  }
  flush();
  return blocks.join(separator);
}

/** Clean, readable Markdown from (sanitized) WordPress HTML. */
export function htmlToMarkdown(html: string): string {
  if (!html) return "";
  const markdown = renderBlocks(buildTree(html).children);
  return `${markdown.replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

// ---------------------------------------------------------------------------------------------
// WordPress REST payload → Kesai shapes.

interface WpRendered {
  rendered?: string;
}

interface WpTerm {
  id?: number;
  slug?: string;
  name?: string;
  taxonomy?: string;
  count?: number;
}

export interface WpPost {
  id?: number;
  slug?: string;
  link?: string;
  date_gmt?: string;
  modified_gmt?: string;
  date?: string;
  modified?: string;
  title?: WpRendered;
  excerpt?: WpRendered;
  content?: WpRendered;
  categories?: number[];
  tags?: number[];
  jetpack_featured_media_url?: string;
  _embedded?: {
    author?: Array<{ name?: string; avatar_urls?: Record<string, string>; code?: string }>;
    "wp:featuredmedia"?: Array<{
      source_url?: string;
      alt_text?: string;
      code?: string;
      media_details?: { width?: number; height?: number };
    }>;
    "wp:term"?: WpTerm[][];
  };
}

function isoUtc(gmt: string | undefined, fallback: string | undefined): string {
  const raw = gmt || fallback;
  if (!raw) return new Date(0).toISOString();
  // WordPress `*_gmt` fields are UTC without a zone designator.
  const date = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(raw) ? raw : `${raw}Z`);
  return Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString();
}

const EXCERPT_MAX = 280;

/** Plain-text excerpt without WordPress's `[…]` / "Continue reading" tails. */
export function cleanExcerpt(html: string, fallbackHtml = ""): string {
  let text = htmlToText(html || "");
  if (!text && fallbackHtml) text = htmlToText(fallbackHtml);
  text = text
    .replace(/\s*(?:Continue reading|Read more)\b.*$/i, "")
    .replace(/\s*(?:\[(?:…|\.\.\.)\]|…|\.\.\.)\s*$/u, "…")
    .trim();
  if (text.length > EXCERPT_MAX) {
    const cut = text.slice(0, EXCERPT_MAX);
    text = `${cut.slice(0, Math.max(cut.lastIndexOf(" "), EXCERPT_MAX - 40)).replace(/[\s,.;:–—-]+$/, "")}…`;
  }
  return text;
}

function terms(post: WpPost, taxonomy: string): BlogTerm[] {
  const groups = post._embedded?.["wp:term"] ?? [];
  const out: BlogTerm[] = [];
  const seen = new Set<string>();
  for (const group of groups) {
    if (!Array.isArray(group)) continue;
    for (const term of group) {
      if (term?.taxonomy !== taxonomy || !term.slug || !term.name) continue;
      if (taxonomy === "category" && term.slug === "uncategorized") continue;
      if (seen.has(term.slug)) continue;
      seen.add(term.slug);
      out.push({ slug: term.slug, name: decodeHtmlEntities(term.name) });
    }
  }
  return out;
}

function featuredImage(post: WpPost, title: string): BlogImage | null {
  const media = post._embedded?.["wp:featuredmedia"]?.[0];
  const url = media && !media.code ? media.source_url : undefined;
  const safe = url ? safeUrl(url, false) : null;
  if (safe && /^https?:\/\//i.test(safe)) {
    return {
      url: safe,
      alt: decodeHtmlEntities(media?.alt_text?.trim() || "") || title,
      width: media?.media_details?.width ?? null,
      height: media?.media_details?.height ?? null,
    };
  }
  const jetpack = post.jetpack_featured_media_url?.trim();
  if (jetpack && /^https?:\/\//i.test(jetpack)) {
    return { url: jetpack, alt: title, width: null, height: null };
  }
  return null;
}

function author(post: WpPost): BlogAuthor | null {
  const raw = post._embedded?.author?.[0];
  if (!raw || raw.code || !raw.name?.trim()) return null;
  const avatars = raw.avatar_urls ?? {};
  const avatar = avatars["96"] ?? avatars["48"] ?? Object.values(avatars).at(-1) ?? null;
  return {
    name: decodeHtmlEntities(raw.name.trim()),
    avatarUrl: avatar && /^https:\/\//i.test(avatar) ? avatar : null,
  };
}

/** Map a WordPress REST v2 post (with `_embedded`) to a card summary; null for unusable posts. */
export function mapPostSummary(post: WpPost): BlogPostSummary | null {
  if (typeof post?.id !== "number" || !post.slug || !BLOG_SLUG_PATTERN.test(post.slug)) {
    return null;
  }
  const title = htmlToText(post.title?.rendered ?? "") || "Untitled";
  return {
    id: post.id,
    slug: post.slug.toLowerCase(),
    title,
    excerpt: cleanExcerpt(post.excerpt?.rendered ?? "", post.content?.rendered ?? ""),
    publishedAt: isoUtc(post.date_gmt, post.date),
    updatedAt: isoUtc(post.modified_gmt, post.modified ?? post.date),
    readingMinutes: estimateReadingMinutes(post.content?.rendered ?? ""),
    author: author(post),
    featuredImage: featuredImage(post, title),
    categories: terms(post, "category"),
  };
}

/** Map a WordPress REST v2 post to the full article: sanitized HTML plus Markdown. */
export function mapPostDetail(
  post: WpPost,
  cmsOrigin: string,
  siteUrl: string,
): BlogPostDetail | null {
  const summary = mapPostSummary(post);
  if (!summary) return null;
  const contentHtml = sanitizeWordPressHtml(post.content?.rendered ?? "", cmsOrigin, siteUrl);
  return {
    ...summary,
    contentHtml,
    contentMarkdown: htmlToMarkdown(contentHtml),
    tags: terms(post, "post_tag"),
  };
}

// ---------------------------------------------------------------------------------------------
// Client: endpoint resolution, short in-isolate cache, graceful failures.

const CACHE_TTL_MS = 60_000;
const CACHE_MAX = 64;
const RESOLVE_TTL_MS = 10 * 60_000;
const FETCH_TIMEOUT_MS = 8_000;
const DEFAULT_PER_PAGE = 12;
const MAX_PER_PAGE = 50;

const POST_FIELDS = [
  "id",
  "slug",
  "date",
  "date_gmt",
  "modified",
  "modified_gmt",
  "title",
  "excerpt",
  "content",
  "categories",
  "tags",
  "jetpack_featured_media_url",
  "_links",
  "_embedded",
].join(",");
const POST_EMBED = "author,wp:featuredmedia,wp:term";

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

interface JsonResult<T> {
  data: T;
  total: number | null;
  totalPages: number | null;
}

export interface WordPressClientOptions {
  cmsOrigin: string;
  siteUrl: string;
  fetch?: FetchLike;
  now?: () => number;
  log?: (message: string) => void;
}

class UpstreamError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
  }
}

function headerInt(headers: Headers, name: string): number | null {
  const value = Number.parseInt(headers.get(name) ?? "", 10);
  return Number.isFinite(value) ? value : null;
}

export interface WordPressClient {
  readonly cmsOrigin: string;
  readonly cmsHost: string;
  listPosts(input?: { page?: number; perPage?: number; category?: string }): Promise<BlogIndexData>;
  getPost(slug: string): Promise<BlogDetailData>;
  sitemapEntries(): Promise<SitemapEntry[]>;
}

export function createWordPressClient(options: WordPressClientOptions): WordPressClient | null {
  const bases = wpApiBase(options.cmsOrigin);
  const cms = parseHttpUrl(options.cmsOrigin);
  if (!bases || !cms) return null;
  const cmsOrigin = `${cms.origin}${cms.pathname.replace(/\/+$/, "")}`;
  const cmsHost = cms.hostname;
  const siteUrl = options.siteUrl.replace(/\/+$/, "");
  const doFetch: FetchLike = options.fetch ?? ((input, init) => fetch(input, init));
  const now = options.now ?? Date.now;
  const log = options.log ?? ((message: string) => console.warn(message));
  const cache = new Map<string, { expires: number; value: Promise<unknown> }>();
  let resolved: { base: string; expires: number } | null = null;

  function cached<T>(key: string, load: () => Promise<T>, ttl = CACHE_TTL_MS): Promise<T> {
    const hit = cache.get(key);
    if (hit && hit.expires > now()) return hit.value as Promise<T>;
    if (hit) cache.delete(key);
    const value = load();
    cache.set(key, { expires: now() + ttl, value });
    // Failures are never cached: the next request retries.
    value.catch(() => cache.delete(key));
    while (cache.size > CACHE_MAX) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
    return value;
  }

  async function request<T>(url: string): Promise<JsonResult<T>> {
    let response: Response;
    try {
      response = await doFetch(url, {
        headers: { accept: "application/json" },
        signal:
          typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
            ? AbortSignal.timeout(FETCH_TIMEOUT_MS)
            : undefined,
      });
    } catch (error) {
      throw new UpstreamError(
        `network error (${error instanceof Error ? error.message : String(error)})`,
        null,
      );
    }
    if (!response.ok) {
      // Drain the body so the connection can be reused.
      await response.body?.cancel().catch(() => {});
      throw new UpstreamError(`HTTP ${response.status}`, response.status);
    }
    const data = (await response.json()) as T;
    return {
      data,
      total: headerInt(response.headers, "x-wp-total"),
      totalPages: headerInt(response.headers, "x-wp-totalpages"),
    };
  }

  /** The API base that answers for this site (custom domains probe WordPress.com first). */
  async function apiBase(): Promise<string> {
    if (!bases) throw new UpstreamError("not configured", null);
    if (!bases.fallback) return bases.primary;
    if (resolved && resolved.expires > now()) return resolved.base;
    const probe = "/posts?per_page=1&_fields=id";
    let base = bases.primary;
    try {
      await request(`${bases.primary}${probe}`);
    } catch {
      base = bases.fallback;
      await request(`${bases.fallback}${probe}`);
    }
    resolved = { base, expires: now() + RESOLVE_TTL_MS };
    return base;
  }

  async function get<T>(path: string): Promise<JsonResult<T>> {
    const base = await apiBase();
    return cached(`GET ${base}${path}`, () => request<T>(`${base}${path}`));
  }

  function warn(what: string, error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    log(`[wordpress] ${what} failed for ${cmsHost}: ${detail}`);
  }

  async function categories(): Promise<BlogCategory[]> {
    const { data } = await get<WpTerm[]>(
      "/categories?per_page=100&hide_empty=true&orderby=count&order=desc&_fields=id,slug,name,count",
    );
    if (!Array.isArray(data)) return [];
    return data
      .filter(
        (c): c is Required<Pick<WpTerm, "id" | "slug" | "name">> & WpTerm =>
          typeof c?.id === "number" &&
          typeof c.slug === "string" &&
          typeof c.name === "string" &&
          c.slug !== "uncategorized" &&
          BLOG_SLUG_PATTERN.test(c.slug) &&
          (c.count ?? 0) > 0,
      )
      .map((c) => ({
        id: c.id,
        slug: c.slug.toLowerCase(),
        name: decodeHtmlEntities(c.name),
        count: c.count ?? 0,
      }));
  }

  function postsQuery(params: Record<string, string | number | undefined>): string {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") search.set(key, String(value));
    }
    search.set("_embed", POST_EMBED);
    search.set("_fields", POST_FIELDS);
    return `/posts?${search.toString()}`;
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
    const empty: BlogIndexData = {
      configured: true,
      cmsHost,
      posts: [],
      total: 0,
      totalPages: 0,
      page,
      categories: [],
      activeCategory,
    };
    const catsRequest = categories();
    // Unfiltered pages fetch posts and categories in parallel; a category filter needs its id first.
    const unfiltered = activeCategory
      ? null
      : get<WpPost[]>(postsQuery({ per_page: perPage, page }));
    unfiltered?.catch(() => {});
    let cats: BlogCategory[] = [];
    let catsFailed = false;
    try {
      cats = await catsRequest;
    } catch (error) {
      catsFailed = true;
      warn("categories", error);
    }
    const category = activeCategory ? cats.find((c) => c.slug === activeCategory) : undefined;
    if (activeCategory && !category) {
      return { ...empty, categories: cats, ...(catsFailed ? { unavailable: true } : {}) };
    }
    try {
      const result = await (unfiltered ??
        get<WpPost[]>(postsQuery({ per_page: perPage, page, categories: category?.id })));
      const posts = (Array.isArray(result.data) ? result.data : [])
        .map(mapPostSummary)
        .filter((p): p is BlogPostSummary => p !== null);
      return {
        ...empty,
        posts,
        total: result.total ?? posts.length,
        totalPages: result.totalPages ?? (posts.length ? 1 : 0),
        categories: cats,
      };
    } catch (error) {
      // WordPress answers 400 for a page past the end: an empty page, not an outage.
      if (error instanceof UpstreamError && error.status === 400) {
        return { ...empty, categories: cats };
      }
      warn("posts", error);
      return { ...empty, categories: cats, unavailable: true };
    }
  }

  async function getPost(slug: string): Promise<BlogDetailData> {
    const clean = slug.trim().toLowerCase();
    if (!BLOG_SLUG_PATTERN.test(clean)) return { configured: true, post: null, related: [] };
    let raw: WpPost | undefined;
    try {
      const { data } = await get<WpPost[]>(postsQuery({ slug: clean, per_page: 1 }));
      raw = Array.isArray(data) ? data[0] : undefined;
    } catch (error) {
      warn(`post "${clean}"`, error);
      return { configured: true, post: null, related: [], unavailable: true };
    }
    const post = raw ? mapPostDetail(raw, cmsOrigin, siteUrl) : null;
    if (!raw || !post) return { configured: true, post: null, related: [] };

    const related: BlogPostSummary[] = [];
    const add = (items: WpPost[]) => {
      for (const item of items) {
        if (related.length >= 3) return;
        const summary = mapPostSummary(item);
        if (!summary || summary.id === post.id || related.some((r) => r.id === summary.id)) {
          continue;
        }
        related.push(summary);
      }
    };
    // Same-category posts first, topped up with the latest ones; both requests run in parallel.
    const firstCategory = post.categories.length > 0 ? raw.categories?.[0] : undefined;
    const [sameCategory, latest] = await Promise.allSettled([
      firstCategory !== undefined
        ? get<WpPost[]>(postsQuery({ categories: firstCategory, exclude: post.id, per_page: 3 }))
        : Promise.resolve(null),
      get<WpPost[]>(postsQuery({ per_page: 4 })),
    ]);
    for (const result of [sameCategory, latest]) {
      if (result.status === "rejected") warn("related posts", result.reason);
      else if (result.value && Array.isArray(result.value.data)) add(result.value.data);
    }
    return { configured: true, post, related };
  }

  async function sitemapEntries(): Promise<SitemapEntry[]> {
    try {
      const { data } = await get<WpPost[]>(
        "/posts?per_page=100&orderby=date&order=desc&_fields=slug,modified_gmt,date_gmt",
      );
      const posts = (Array.isArray(data) ? data : []).filter(
        (p) => typeof p?.slug === "string" && BLOG_SLUG_PATTERN.test(p.slug),
      );
      const entries: SitemapEntry[] = posts.map((p) => ({
        path: `/blog/${(p.slug ?? "").toLowerCase()}`,
        lastmod: isoUtc(p.modified_gmt, p.date_gmt),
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

  return { cmsOrigin, cmsHost, listPosts, getPost, sitemapEntries };
}

// ---------------------------------------------------------------------------------------------
// Public API (prefers Webflow CMS Data API v2 when configured, else WordPress `CMS_ORIGIN`).

let defaultClient: { key: string; client: WordPressClient | null } | null = null;

function webflowConfigFromEnv(): { apiToken: string; collectionId: string } | null {
  try {
    const env = serverEnv();
    if (env.WEBFLOW_API_TOKEN && env.WEBFLOW_COLLECTION_ID) {
      return { apiToken: env.WEBFLOW_API_TOKEN, collectionId: env.WEBFLOW_COLLECTION_ID };
    }
    return null;
  } catch {
    const token = typeof process !== "undefined" ? process.env.WEBFLOW_API_TOKEN?.trim() : "";
    const collectionId =
      typeof process !== "undefined" ? process.env.WEBFLOW_COLLECTION_ID?.trim() : "";
    return token && collectionId ? { apiToken: token, collectionId } : null;
  }
}

function cmsOriginFromEnv(): string | null {
  try {
    return serverEnv().CMS_ORIGIN ?? null;
  } catch {
    // A malformed env var must not take the site down; treat it as unset.
    const raw = typeof process !== "undefined" ? process.env.CMS_ORIGIN : undefined;
    return parseHttpUrl(raw) ? (raw ?? null) : null;
  }
}

function client(): WordPressClient | null {
  const wf = webflowConfigFromEnv();
  const cmsOrigin = cmsOriginFromEnv();
  const key = wf
    ? `webflow:${wf.collectionId}:${wf.apiToken.length}|${site.SITE_URL}`
    : `wp:${cmsOrigin ?? ""}|${site.SITE_URL}`;
  if (defaultClient?.key === key) return defaultClient.client;
  const next = wf
    ? createWebflowClient({
        apiToken: wf.apiToken,
        collectionId: wf.collectionId,
        siteUrl: site.SITE_URL,
      })
    : cmsOrigin
      ? createWordPressClient({ cmsOrigin, siteUrl: site.SITE_URL })
      : null;
  defaultClient = { key, client: next };
  return next;
}

export function isCmsConfigured(): boolean {
  return client() !== null;
}

export async function listBlogPosts(
  input: { page?: number; perPage?: number; category?: string } = {},
): Promise<BlogIndexData> {
  const wp = client();
  if (!wp) {
    return {
      configured: false,
      cmsHost: null,
      posts: [],
      total: 0,
      totalPages: 0,
      page: Math.max(1, Math.floor(input.page ?? 1)),
      categories: [],
      activeCategory: null,
    };
  }
  return wp.listPosts(input);
}

export async function getBlogPost(slug: string): Promise<BlogDetailData> {
  const wp = client();
  if (!wp) return { configured: false, post: null, related: [] };
  return wp.getPost(slug);
}

export async function getBlogSitemapEntries(): Promise<SitemapEntry[]> {
  const wp = client();
  return wp ? wp.sitemapEntries() : [];
}

// ---------------------------------------------------------------------------------------------
// Markdown documents for `Accept: text/markdown` on `/blog` and `/blog/<slug>`.

function yamlString(value: string): string {
  return JSON.stringify(value.replace(/[\r\n]+/g, " "));
}

/** The `/blog` index or one article as Markdown with frontmatter; null when there is none. */
export async function getBlogMarkdown(pathname: string): Promise<string | null> {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  const base = site.SITE_URL.replace(/\/+$/, "");
  if (path === "/blog") {
    const data = await listBlogPosts({ perPage: 25 });
    if (!data.configured) return null;
    const lines = [
      "---",
      `title: ${yamlString(`Blog — ${site.SITE_NAME}`)}`,
      `url: ${yamlString(`${base}/blog`)}`,
      `rss: ${yamlString(`${base}/blog/rss.xml`)}`,
      "---",
      "",
      `# ${site.SITE_NAME} Blog`,
      "",
      "Deep dives on open-source UI libraries, bundle benchmarks, accessibility, and building with Kesai.",
      "",
    ];
    if (data.posts.length === 0) {
      lines.push(
        data.unavailable ? "Articles are temporarily unavailable." : "No posts published yet.",
        "",
      );
    }
    for (const post of data.posts) {
      const date = post.publishedAt.slice(0, 10);
      lines.push(
        `- [${post.title.replace(/([[\]])/g, "\\$1")}](${base}/blog/${post.slug}) (${date}, ${post.readingMinutes} min read)${post.excerpt ? ` — ${post.excerpt}` : ""}`,
      );
    }
    lines.push("", `RSS: ${base}/blog/rss.xml`, "");
    return lines.join("\n");
  }
  const slug = path.startsWith("/blog/") ? path.slice("/blog/".length) : "";
  if (!slug || slug.includes("/") || !BLOG_SLUG_PATTERN.test(slug)) return null;
  const data = await getBlogPost(slug);
  if (!data.post) {
    if (!data.unavailable) return null;
    return [
      "---",
      `url: ${yamlString(`${base}/blog/${slug}`)}`,
      "---",
      "",
      "# Article temporarily unavailable",
      "",
      `The blog is not reachable right now. Try again shortly or open ${base}/blog/${slug}.`,
      "",
    ].join("\n");
  }
  const post = data.post;
  const url = `${base}/blog/${post.slug}`;
  const frontmatter = [
    "---",
    `title: ${yamlString(post.title)}`,
    `url: ${yamlString(url)}`,
    ...(post.excerpt ? [`description: ${yamlString(post.excerpt)}`] : []),
    `published: ${yamlString(post.publishedAt)}`,
    `updated: ${yamlString(post.updatedAt)}`,
    ...(post.author ? [`author: ${yamlString(post.author.name)}`] : []),
    ...(post.categories.length
      ? [`categories: [${post.categories.map((c) => yamlString(c.name)).join(", ")}]`]
      : []),
    ...(post.tags.length ? [`tags: [${post.tags.map((t) => yamlString(t.name)).join(", ")}]`] : []),
    `reading_minutes: ${post.readingMinutes}`,
    ...(post.featuredImage ? [`image: ${yamlString(post.featuredImage.url)}`] : []),
    "---",
    "",
  ];
  const related = data.related.length
    ? [
        "",
        "## Related articles",
        "",
        ...data.related.map(
          (r) => `- [${r.title.replace(/([[\]])/g, "\\$1")}](${base}/blog/${r.slug})`,
        ),
        "",
      ]
    : [];
  return [
    ...frontmatter,
    `# ${post.title}`,
    "",
    ...(post.excerpt ? [`> ${post.excerpt}`, ""] : []),
    post.contentMarkdown.trim(),
    ...related,
    "",
  ].join("\n");
}
