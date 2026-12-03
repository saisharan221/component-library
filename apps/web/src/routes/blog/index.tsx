// `/blog`: native, SEO-first index of the WordPress.com marketing blog. A featured lead on the
// first page, category chips, a responsive card grid and prev/next pagination; honest empty states
// when no CMS is configured, nothing is published, or WordPress is briefly unreachable.
import { button, buttonRow, chip, chipCount, cn, Icon } from "@cc/ui";
import { createFileRoute, Link, type SearchSchemaInput } from "@tanstack/react-router";
import { BlogCard, FeaturedPost, RssIcon } from "../../components/BlogCards.tsx";
import { fetchBlogIndex } from "../../lib/blog.functions.ts";
import { breadcrumbJsonLd, itemListJsonLd, jsonLdScript, seo } from "../../lib/seo.ts";
import { site } from "../../lib/site.ts";
import type { BlogIndexData } from "../../lib/wordpress.server.ts";

interface BlogSearch {
  category?: string;
  page?: number;
}

const CATEGORY_PATTERN = /^[a-z0-9-]{1,120}$/;
const TITLE = "Engineering & UI Guides";
const SUBTITLE =
  "Deep dives on open-source UI libraries, bundle benchmarks, accessibility, and building with Kesai.";

export const Route = createFileRoute("/blog/")({
  validateSearch: (search: Record<string, unknown> & SearchSchemaInput): BlogSearch => {
    const category =
      typeof search.category === "string" ? search.category.trim().toLowerCase() : "";
    const page = Number(search.page);
    return {
      ...(CATEGORY_PATTERN.test(category) ? { category } : {}),
      ...(Number.isInteger(page) && page > 1 && page <= 1000 ? { page } : {}),
    };
  },
  loaderDeps: ({ search }) => ({ category: search.category, page: search.page ?? 1 }),
  loader: ({ deps }) => fetchBlogIndex({ data: { page: deps.page, category: deps.category } }),
  head: ({ loaderData }) => {
    const category = loaderData?.categories.find((c) => c.slug === loaderData.activeCategory);
    const page = loaderData?.page ?? 1;
    const title = category ? `${category.name} · Blog` : page > 1 ? `Blog · Page ${page}` : "Blog";
    const head = seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title,
      description: category
        ? `${category.name} articles from the ${site.SITE_NAME} blog. ${SUBTITLE}`
        : SUBTITLE,
      path: "/blog",
    });
    // Filtered and paged views are variations of /blog: keep them out of the index, follow links.
    if (category || page > 1) head.meta.push({ name: "robots", content: "noindex, follow" });
    const posts = loaderData?.posts ?? [];
    const scripts = [
      jsonLdScript(breadcrumbJsonLd(site.SITE_URL, [{ name: "Blog", path: "/blog" }])),
    ];
    if (posts.length) {
      scripts.push(
        jsonLdScript(
          itemListJsonLd(
            site.SITE_URL,
            `${site.SITE_NAME} Blog`,
            posts.map((p) => ({ name: p.title, path: `/blog/${p.slug}` })),
          ),
        ),
      );
    }
    return {
      ...head,
      links: loaderData?.configured
        ? [
            ...head.links,
            {
              rel: "alternate",
              type: "application/rss+xml",
              title: `${site.SITE_NAME} Blog RSS`,
              href: "/blog/rss.xml",
            },
          ]
        : head.links,
      scripts,
    };
  },
  component: BlogIndexPage,
});

function BlogIndexPage() {
  const data = Route.useLoaderData();
  const showFeatured = data.page === 1 && !data.activeCategory && data.posts.length > 0;
  const [lead, ...rest] = data.posts;
  const gridPosts = showFeatured ? rest : data.posts;

  return (
    <div className="frame pt-14 pb-4 sm:pt-20">
      <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <div className="min-w-0 max-w-2xl">
          <p className="meta-label">Blog</p>
          <h1 className="mt-3 text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.02] font-medium tracking-[-0.04em]">
            {TITLE}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-fg-muted sm:text-lg">{SUBTITLE}</p>
        </div>
        {data.configured && (
          <a
            href="/blog/rss.xml"
            className={button("secondary", "sm")}
            aria-label={`${site.SITE_NAME} Blog RSS feed`}
          >
            <RssIcon size={14} />
            RSS
          </a>
        )}
      </header>

      {data.configured && data.categories.length > 0 && <CategoryChips data={data} />}

      <div className="mt-10">
        {!data.configured ? (
          <ComingSoon />
        ) : data.posts.length === 0 ? (
          <EmptyPosts data={data} />
        ) : (
          <>
            {showFeatured && lead && <FeaturedPost post={lead} />}
            {gridPosts.length > 0 && (
              <section aria-label="Articles" className={cn(showFeatured && "mt-14")}>
                <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
                  {gridPosts.map((post) => (
                    <BlogCard key={post.id} post={post} />
                  ))}
                </div>
              </section>
            )}
            <Pagination data={data} />
          </>
        )}
      </div>
    </div>
  );
}

function CategoryChips({ data }: { data: BlogIndexData }) {
  return (
    <nav aria-label="Categories" className="-mx-[var(--frame-x)] mt-10">
      <ul className="flex gap-2 overflow-x-auto px-[var(--frame-x)] pb-1 [mask-image:linear-gradient(to_right,transparent,#000_var(--frame-x),#000_calc(100%-var(--frame-x)),transparent)] [scrollbar-width:none] sm:flex-wrap sm:overflow-visible sm:[mask-image:none]">
        <li>
          <Link
            to="/blog"
            search={{}}
            className={chip(!data.activeCategory)}
            aria-current={!data.activeCategory ? "page" : undefined}
          >
            All
            {/* Posts can sit in several categories, so "All" counts posts, not category sums. */}
            {!data.activeCategory && data.total > 0 && (
              <span className={chipCount(true)}>{data.total}</span>
            )}
          </Link>
        </li>
        {data.categories.slice(0, 12).map((c) => {
          const active = c.slug === data.activeCategory;
          return (
            <li key={c.slug}>
              <Link
                to="/blog"
                search={{ category: c.slug }}
                className={chip(active)}
                aria-current={active ? "page" : undefined}
              >
                {c.name}
                <span className={chipCount(active)}>{c.count}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Pagination({ data }: { data: BlogIndexData }) {
  if (data.totalPages <= 1) return null;
  const category = data.activeCategory ?? undefined;
  const prev = data.page > 1 ? data.page - 1 : null;
  const next = data.page < data.totalPages ? data.page + 1 : null;
  const pageSearch = (page: number) => ({
    ...(category ? { category } : {}),
    ...(page > 1 ? { page } : {}),
  });
  const disabled = "pointer-events-none opacity-40";
  return (
    <nav
      aria-label="Pagination"
      className="mt-16 flex items-center justify-between gap-4 border-t border-line/60 pt-8"
    >
      {prev ? (
        <Link to="/blog" search={pageSearch(prev)} className={button("secondary", "md")} rel="prev">
          <Icon name="arrowRight" size={16} className="rotate-180" />
          Newer
        </Link>
      ) : (
        <span aria-hidden="true" className={button("secondary", "md", disabled)}>
          <Icon name="arrowRight" size={16} className="rotate-180" />
          Newer
        </span>
      )}
      <p className="text-meta text-fg-subtle tabular-nums">
        Page {data.page} of {data.totalPages}
      </p>
      {next ? (
        <Link to="/blog" search={pageSearch(next)} className={button("secondary", "md")} rel="next">
          Older
          <Icon name="arrowRight" size={16} />
        </Link>
      ) : (
        <span aria-hidden="true" className={button("secondary", "md", disabled)}>
          Older
          <Icon name="arrowRight" size={16} />
        </span>
      )}
    </nav>
  );
}

function EmptyCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-stage bg-surface p-8 shadow-tile sm:p-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full opacity-60 blur-3xl"
        style={{ background: "color-mix(in oklab, var(--accent) 22%, transparent)" }}
      />
      <div className="relative max-w-xl">
        <h2 className="text-2xl font-semibold tracking-[-0.03em] text-fg sm:text-3xl">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function ComingSoon() {
  return (
    <EmptyCard title="Articles are on the way.">
      <p className="mt-3 text-base leading-relaxed text-fg-muted">
        In the meantime, compare live components or connect {site.SITE_NAME} MCP to your coding
        agent.
      </p>
      <div className={cn(buttonRow, "mt-8")}>
        <Link to="/compare" className={button("primary", "lg")}>
          Compare components
          <Icon name="arrowRight" size={16} />
        </Link>
        <Link to="/" hash="mcp" className={button("secondary", "lg")}>
          Connect MCP
        </Link>
      </div>
    </EmptyCard>
  );
}

function EmptyPosts({ data }: { data: BlogIndexData }) {
  if (data.unavailable) {
    return (
      <EmptyCard title="The blog is taking a moment.">
        <p className="mt-3 text-base leading-relaxed text-fg-muted">
          Articles couldn&apos;t be loaded right now. Try again in a minute.
        </p>
        <div className={cn(buttonRow, "mt-8")}>
          <Link to="/blog" search={{}} reloadDocument className={button("primary", "lg")}>
            Try again
          </Link>
          <Link to="/compare" className={button("secondary", "lg")}>
            Compare components
          </Link>
        </div>
      </EmptyCard>
    );
  }
  if (data.activeCategory) {
    return (
      <EmptyCard title="No posts in this category">
        <p className="mt-3 text-base leading-relaxed text-fg-muted">
          Nothing has been published here yet. Browse every article instead.
        </p>
        <div className={cn(buttonRow, "mt-8")}>
          <Link to="/blog" search={{}} className={chip(false)}>
            <Icon name="x" size={14} />
            Clear filter
          </Link>
        </div>
      </EmptyCard>
    );
  }
  if (data.page > 1) {
    return (
      <EmptyCard title="No more posts">
        <p className="mt-3 text-base leading-relaxed text-fg-muted">
          You&apos;ve reached the end of the archive.
        </p>
        <div className={cn(buttonRow, "mt-8")}>
          <Link to="/blog" search={{}} className={button("primary", "lg")}>
            Latest articles
          </Link>
        </div>
      </EmptyCard>
    );
  }
  return (
    <EmptyCard title="No posts published yet">
      <p className="mt-3 text-base leading-relaxed text-fg-muted">
        The first articles are being written. Meanwhile, compare live components side by side.
      </p>
      <div className={cn(buttonRow, "mt-8")}>
        <Link to="/compare" className={button("primary", "lg")}>
          Compare components
          <Icon name="arrowRight" size={16} />
        </Link>
        <Link to="/" hash="mcp" className={button("secondary", "lg")}>
          Connect MCP
        </Link>
      </div>
    </EmptyCard>
  );
}
