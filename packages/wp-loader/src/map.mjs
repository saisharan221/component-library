// Pure mapping and sanitising for WordPress posts (spec 08.5, ARCHITECTURE.md §3).
// Rules:
//   - title: Videntic or Yoast title (Yoast %%vars%% resolved), else the post title; capped at 60 chars
//   - description: Videntic or Yoast description, else the excerpt
//   - JSON-LD from _videntic_json_ld (or the connector's Article _videntic_schema_json), escaped for <script>
//   - _videntic_head_html: only <link>/<meta>, never a canonical or a robots meta
//   - WordPress's robots value and canonical (yoast_head, yoast_head_json, link) are never used
import sanitizeHtml from "sanitize-html";

export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 160;

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”" };

/** Decode the HTML entities WordPress puts in rendered titles and excerpts. */
export function decodeEntities(s) {
  return String(s ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** HTML → plain text, whitespace collapsed. */
export function htmlToText(html) {
  const text = sanitizeHtml(String(html ?? ""), { allowedTags: [], allowedAttributes: {} });
  return decodeEntities(text).replace(/\s+/g, " ").trim();
}

/** Cut on a word boundary so the result is at most `max` characters. */
export function capText(text, max, ellipsis = "") {
  const s = String(text ?? "").replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  const room = max - ellipsis.length;
  let cut = s.slice(0, room + 1);
  const space = cut.lastIndexOf(" ");
  cut = space > room * 0.5 ? cut.slice(0, space) : s.slice(0, room);
  return cut.replace(/[\s,;:–—-]+$/u, "") + ellipsis;
}

/** Resolve the Yoast title variables that make sense outside WordPress; drop the rest. */
export function resolveYoastVars(template, { postTitle = "", siteName = "", excerpt = "" } = {}) {
  const vars = { title: postTitle, sitename: siteName, sitetitle: siteName, sep: "-", excerpt, page: "", pagenumber: "", pagetotal: "", primary_category: "", category: "" };
  return String(template ?? "")
    .replace(/%%([a-z_]+)%%/gi, (_, name) => vars[name.toLowerCase()] ?? "")
    .replace(/\s+-\s*$/, "")
    .replace(/^\s*-\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

const nonEmpty = (...xs) => xs.map((x) => (typeof x === "string" ? x.trim() : "")).find(Boolean) ?? "";

export function mapTitle(post, { siteName = "" } = {}) {
  const meta = post.meta ?? {};
  const postTitle = decodeEntities(post.title?.raw ?? htmlToText(post.title?.rendered));
  const yoast = meta._yoast_wpseo_title ? resolveYoastVars(meta._yoast_wpseo_title, { postTitle, siteName }) : "";
  return capText(nonEmpty(meta._videntic_seo_title, yoast, postTitle), TITLE_MAX);
}

export function mapDescription(post) {
  const meta = post.meta ?? {};
  const excerpt = htmlToText(post.excerpt?.raw || post.excerpt?.rendered).replace(/\s*\[(…|&hellip;|\.\.\.)\]\s*$/, "");
  const desc = nonEmpty(meta._videntic_meta_description, meta._yoast_wpseo_metadesc && !/%%/.test(meta._yoast_wpseo_metadesc) ? meta._yoast_wpseo_metadesc : "", excerpt);
  return capText(decodeEntities(desc), DESCRIPTION_MAX, "…");
}

/**
 * Serialise a value for <script type="application/ld+json">. `<`, `>`, `&` and the
 * JS line separators are escaped, so stored data can never close the script tag.
 */
export function serializeJsonLd(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function rewriteOrigin(value, from, to) {
  if (!from || !to) return value;
  if (typeof value === "string") return value.split(from).join(to);
  if (Array.isArray(value)) return value.map((v) => rewriteOrigin(v, from, to));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, rewriteOrigin(v, from, to)]));
  return value;
}

/** Parsed JSON-LD (object or list only) from the Videntic meta, CMS origin rewritten to the site. */
export function mapJsonLd(post, { cmsOrigin, siteOrigin } = {}) {
  const meta = post.meta ?? {};
  for (const raw of [meta._videntic_json_ld, meta._videntic_schema_json]) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    try {
      const value = JSON.parse(raw);
      if (value && typeof value === "object") return rewriteOrigin(value, cmsOrigin, siteOrigin);
    } catch {
      // invalid JSON never reaches the page
    }
  }
  return null;
}

const ROBOTS_NAMES = new Set(["robots", "googlebot", "bingbot", "googlebot-news", "slurp"]);

/**
 * `_videntic_head_html` → the <link>/<meta> tags we may print. Every other element is
 * dropped with its content; canonical links, robots metas and og:url are removed
 * because the site renders its own (canonical is always on SITE_URL).
 * Returns [{ tag: "link" | "meta", attrs: { … } }].
 */
export function sanitizeHeadTags(html) {
  const clean = sanitizeHtml(String(html ?? ""), {
    allowedTags: ["link", "meta"],
    allowedAttributes: { link: ["rel", "href", "hreflang", "type", "sizes", "media"], meta: ["name", "property", "content"] },
    allowedSchemes: ["https", "http"],
    nonTextTags: ["script", "style", "textarea", "option", "noscript", "template", "title", "iframe", "object", "svg", "math"],
    selfClosing: ["link", "meta"],
    exclusiveFilter(frame) {
      const a = frame.attribs ?? {};
      if (frame.tag === "link") {
        const rel = String(a.rel ?? "").toLowerCase().split(/\s+/);
        return !a.href || rel.includes("canonical");
      }
      if (frame.tag === "meta") {
        const name = String(a.name ?? "").toLowerCase();
        const prop = String(a.property ?? "").toLowerCase();
        return ROBOTS_NAMES.has(name) || prop === "og:url" || (!a.content && a.content !== "");
      }
      return false;
    },
  });
  // sanitize-html keeps stray text; take only the (already sanitised) tags.
  const tags = [];
  for (const m of clean.matchAll(/<(link|meta)\b([^>]*?)\s*\/?>/gi)) {
    const attrs = {};
    for (const [, k, v] of m[2].matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)="([^"]*)"/g)) attrs[k.toLowerCase()] = decodeEntities(v);
    tags.push({ tag: m[1].toLowerCase(), attrs });
  }
  return tags;
}

const escAttr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Head tags back to HTML (attribute values escaped). */
export function headTagsToHtml(tags) {
  return tags.map(({ tag, attrs }) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${escAttr(v)}"`).join(" ")}>`).join("\n");
}

/** Post body HTML, sanitised. Links to the CMS origin are rewritten to the site. */
export function sanitizeContent(html, { cmsOrigin, siteOrigin } = {}) {
  return sanitizeHtml(String(html ?? ""), {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "img", "figure", "figcaption", "picture", "source", "video", "del", "ins", "sup", "sub", "details", "summary", "mark", "kbd"],
    allowedAttributes: {
      a: ["href", "name", "target", "rel", "title"],
      img: ["src", "srcset", "sizes", "alt", "title", "width", "height", "loading", "decoding"],
      source: ["src", "srcset", "type", "media", "sizes"],
      video: ["src", "poster", "controls", "width", "height", "muted", "loop", "playsinline"],
      code: ["class"],
      pre: ["class"],
      th: ["colspan", "rowspan", "scope"],
      td: ["colspan", "rowspan"],
      "*": ["id"],
    },
    allowedSchemes: ["https", "http", "mailto"],
    allowedSchemesByTag: { img: ["https", "http", "data"] },
    transformTags: {
      a: (tagName, attribs) => {
        const out = { ...attribs };
        if (cmsOrigin && siteOrigin && out.href?.startsWith(cmsOrigin + "/blog/")) out.href = siteOrigin + out.href.slice(cmsOrigin.length);
        if (out.target === "_blank") out.rel = "noopener noreferrer";
        return { tagName, attribs: out };
      },
    },
  });
}

function embeddedTerms(post, taxonomy) {
  return (post._embedded?.["wp:term"] ?? []).flat().filter((t) => t?.taxonomy === taxonomy).map((t) => ({ id: t.id, name: decodeEntities(t.name), slug: t.slug }));
}

export function featuredImageOf(post) {
  const m = post._embedded?.["wp:featuredmedia"]?.[0];
  if (!m?.source_url) return null;
  return {
    src: m.source_url,
    alt: decodeEntities(m.alt_text || ""),
    width: m.media_details?.width ?? null,
    height: m.media_details?.height ?? null,
  };
}

/**
 * One WordPress REST post (with _embed, ideally context=edit) → the entry data the site renders.
 * There is deliberately no robots field, and `canonical` is built only from siteUrl.
 */
export function mapPost(post, { siteUrl, apiUrl, siteName = "" } = {}) {
  const siteOrigin = siteUrl ? new URL(siteUrl).origin : undefined;
  const cmsOrigin = apiUrl ? new URL(apiUrl).origin : undefined;
  const headTags = sanitizeHeadTags(post.meta?._videntic_head_html);
  const jsonLd = mapJsonLd(post, { cmsOrigin, siteOrigin });
  const authorName = post._embedded?.author?.[0]?.name;
  return {
    id: post.id,
    slug: post.slug,
    title: mapTitle(post, { siteName }),
    postTitle: decodeEntities(post.title?.raw ?? htmlToText(post.title?.rendered)),
    description: mapDescription(post),
    excerpt: htmlToText(post.excerpt?.rendered ?? post.excerpt?.raw),
    date: post.date_gmt ? post.date_gmt + "Z" : post.date,
    modified: post.modified_gmt ? post.modified_gmt + "Z" : post.modified,
    canonical: siteOrigin ? `${siteOrigin}/blog/${post.slug}/` : undefined,
    author: authorName ? decodeEntities(authorName) : undefined,
    categories: embeddedTerms(post, "category"),
    tags: embeddedTerms(post, "post_tag"),
    featuredImage: featuredImageOf(post),
    headTags,
    headHtml: headTagsToHtml(headTags),
    jsonLd,
    jsonLdScript: jsonLd ? serializeJsonLd(jsonLd) : null,
    contentHtml: sanitizeContent(post.content?.rendered, { cmsOrigin, siteOrigin }),
  };
}
