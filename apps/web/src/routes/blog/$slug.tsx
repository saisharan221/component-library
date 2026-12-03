// `/blog/<slug>`: one WordPress.com article, rendered natively. Sanitized HTML (see
// `sanitizeWordPressHtml`) inside `.wp-prose`, BlogPosting JSON-LD, a conversion card and related
// posts. Unknown slugs 404; a brief WordPress outage shows a retry state instead of a false 404.
import { button, buttonRow, cn, Icon } from "@cc/ui";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { BlogCard, CategoryPills, PostMeta } from "../../components/BlogCards.tsx";
import { Breadcrumbs, crumbLink } from "../../components/CompareGrid.tsx";
import { fetchBlogPost } from "../../lib/blog.functions.ts";
import { blogImageSrcSet, blogImageUrl, formatBlogDate, wasUpdated } from "../../lib/blog.ts";
import { blogPostingJsonLd, breadcrumbJsonLd, jsonLdScript, seo } from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";
import type { BlogPostDetail } from "../../lib/wordpress.server.ts";
import blogStylesheet from "../../styles/blog.css?url";

const SLUG_PATTERN = /^[a-z0-9-]+$/i;

export const Route = createFileRoute("/blog/$slug")({
  loader: async ({ params }) => {
    if (!SLUG_PATTERN.test(params.slug) || params.slug.length > 200) throw notFound();
    const result = await fetchBlogPost({ data: { slug: params.slug } });
    if (result.configured && !result.post && !result.unavailable) throw notFound();
    // Without a CMS there is no article to show at any slug.
    if (!result.configured) throw notFound();
    return result;
  },
  head: ({ params, loaderData }) => {
    const post = loaderData?.post;
    const path = `/blog/${params.slug.toLowerCase()}`;
    const links = [{ rel: "stylesheet", href: blogStylesheet }];
    if (!post) {
      const head = seo({
        siteUrl: site.SITE_URL,
        siteName: site.SITE_NAME,
        title: "Blog",
        path,
      });
      head.meta.push({ name: "robots", content: "noindex" });
      return { ...head, links: [...head.links, ...links] };
    }
    const section = post.categories[0]?.name ?? null;
    const head = seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: post.title,
      description: post.excerpt || undefined,
      path: `/blog/${post.slug}`,
      image: post.featuredImage?.url,
      imageWidth: post.featuredImage?.width,
      imageHeight: post.featuredImage?.height,
      type: "article",
      article: {
        publishedTime: post.publishedAt,
        modifiedTime: post.updatedAt,
        author: post.author?.name,
        section,
        tags: post.tags.map((t) => t.name),
      },
    });
    const crumbs = [
      { name: "Blog", path: "/blog" },
      { name: post.title, path: `/blog/${post.slug}` },
    ];
    return {
      ...head,
      links: [
        ...head.links,
        ...links,
        {
          rel: "alternate",
          type: "application/rss+xml",
          title: `${site.SITE_NAME} Blog RSS`,
          href: "/blog/rss.xml",
        },
      ],
      scripts: [
        jsonLdScript(
          blogPostingJsonLd(site.SITE_URL, {
            title: post.title,
            path: `/blog/${post.slug}`,
            description: post.excerpt || undefined,
            image: post.featuredImage?.url,
            publishedAt: post.publishedAt,
            updatedAt: post.updatedAt,
            authorName: post.author?.name,
            section,
            keywords: post.tags.map((t) => t.name),
            siteName: site.SITE_NAME,
          }),
        ),
        jsonLdScript(breadcrumbJsonLd(site.SITE_URL, crumbs)),
      ],
    };
  },
  component: BlogPostPage,
});

function BlogPostPage() {
  const { post, related } = Route.useLoaderData();
  if (!post) return <Unavailable />;
  return (
    <>
      <Article post={post} />
      {related.length > 0 && (
        <section aria-labelledby="related-heading" className="frame mt-24">
          <div className="flex items-end justify-between gap-4 border-t border-line/60 pt-10">
            <h2 id="related-heading" className="text-2xl font-semibold tracking-[-0.03em]">
              Keep reading
            </h2>
            <Link
              to="/blog"
              className="group inline-flex items-center gap-1.5 text-ui font-medium text-accent-ink transition-colors hover:text-fg"
            >
              All articles
              <Icon
                name="arrowRight"
                size={14}
                className="transition-transform duration-200 group-hover:translate-x-0.5"
              />
            </Link>
          </div>
          <div className="mt-8 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((p) => (
              <BlogCard key={p.id} post={p} headingLevel={3} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function Article({ post }: { post: BlogPostDetail }) {
  const category = post.categories[0];
  const updated = wasUpdated(post.publishedAt, post.updatedAt)
    ? formatBlogDate(post.updatedAt)
    : null;
  const image = post.featuredImage;
  return (
    <article className="pt-10 sm:pt-14">
      <header className="frame max-w-3xl">
        <Breadcrumbs
          trail={[
            <Link key="blog" to="/blog" className={crumbLink}>
              Blog
            </Link>,
            ...(category
              ? [
                  <Link
                    key="category"
                    to="/blog"
                    search={{ category: category.slug }}
                    className={crumbLink}
                  >
                    {category.name}
                  </Link>,
                ]
              : []),
          ]}
          current={post.title}
        />
        <CategoryPills categories={post.categories} max={3} className="mt-10" />
        <h1 className="mt-4 text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.06] font-semibold tracking-[-0.04em] text-fg">
          {post.title}
        </h1>
        {post.excerpt && (
          <p className="mt-5 text-lg leading-relaxed text-fg-muted sm:text-xl sm:leading-relaxed">
            {post.excerpt}
          </p>
        )}
        <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-2 border-y border-line/60 py-4">
          <PostMeta post={post} avatar={28} />
          {updated && (
            <span className="text-meta text-fg-subtle">
              <span aria-hidden="true" className="mr-2 max-sm:hidden">
                ·
              </span>
              Updated{" "}
              <time dateTime={post.updatedAt} className="tabular-nums">
                {updated}
              </time>
            </span>
          )}
        </div>
      </header>

      {image && (
        <figure className="frame mt-10 max-w-5xl">
          <img
            src={blogImageUrl(image.url, 1200)}
            srcSet={blogImageSrcSet(image.url, 1200)}
            alt={image.alt}
            width={image.width ?? undefined}
            height={image.height ?? undefined}
            loading="eager"
            decoding="async"
            fetchPriority="high"
            className="h-auto w-full rounded-card bg-surface-2 object-cover shadow-tile"
          />
        </figure>
      )}

      <div
        className="wp-prose frame mt-12 max-w-3xl"
        // Sanitized server-side by sanitizeWordPressHtml (no scripts, handlers or unsafe URLs).
        dangerouslySetInnerHTML={{ __html: post.contentHtml }}
      />

      {post.tags.length > 0 && (
        <ul className="frame mt-10 flex max-w-3xl flex-wrap gap-2" aria-label="Tags">
          {post.tags.slice(0, 12).map((t) => (
            <li
              key={t.slug}
              className="inline-flex h-7 items-center rounded-full bg-surface px-3 text-meta text-fg-muted"
            >
              #{t.name}
            </li>
          ))}
        </ul>
      )}

      <ConversionCard />
    </article>
  );
}

function ConversionCard() {
  return (
    <aside className="frame mt-16 max-w-3xl">
      <div className="relative overflow-hidden rounded-stage bg-surface p-7 shadow-tile sm:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -bottom-28 size-72 rounded-full opacity-70 blur-3xl"
          style={{ background: "color-mix(in oklab, var(--accent) 24%, transparent)" }}
        />
        <div className="relative">
          <p className="meta-label">{site.SITE_NAME}</p>
          <p className="mt-2 max-w-xl text-xl leading-snug font-semibold tracking-[-0.025em] text-fg sm:text-2xl">
            Compare UI components side by side — or query them from your coding agent.
          </p>
          <div className={cn(buttonRow, "mt-7")}>
            <Link to="/compare" className={button("primary", "lg")}>
              Compare components
              <Icon name="arrowRight" size={16} />
            </Link>
            <Link to="/" hash="mcp" className={button("secondary", "lg")}>
              <Icon name="terminal" size={16} />
              Connect MCP
            </Link>
          </div>
        </div>
      </div>
    </aside>
  );
}

function Unavailable() {
  return (
    <div className="frame max-w-3xl pt-14 sm:pt-20">
      <Breadcrumbs
        trail={[
          <Link key="blog" to="/blog" className={crumbLink}>
            Blog
          </Link>,
        ]}
        current="Article"
      />
      <div className="mt-10 rounded-stage bg-surface p-8 shadow-tile sm:p-12">
        <h1 className="text-2xl font-semibold tracking-[-0.03em] text-fg sm:text-3xl">
          This article is taking a moment.
        </h1>
        <p className="mt-3 text-base leading-relaxed text-fg-muted">
          The blog couldn&apos;t be reached right now. Try again in a minute.
        </p>
        <div className={cn(buttonRow, "mt-8")}>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className={button("primary", "lg")}
          >
            Try again
          </button>
          <Link to="/blog" className={button("secondary", "lg")}>
            All articles
          </Link>
        </div>
      </div>
    </div>
  );
}
