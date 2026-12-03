// Cards and metadata for the `/blog` pages: the featured lead, grid cards (with a typographic
// header when a post has no image), category pills and the author · date · reading-time line.
import { cn } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { blogImageSrcSet, blogImageUrl, formatBlogDate } from "../lib/blog.ts";
import type { BlogAuthor, BlogPostSummary, BlogTerm } from "../lib/wordpress.server.ts";

export function RssIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 11a9 9 0 0 1 9 9" />
      <path d="M4 4a16 16 0 0 1 16 16" />
      <circle cx="5" cy="19" r="1" fill="currentColor" />
    </svg>
  );
}

export function CategoryPills({
  categories,
  max = 2,
  className,
}: {
  categories: BlogTerm[];
  max?: number;
  className?: string;
}) {
  if (categories.length === 0) return null;
  return (
    <ul className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {categories.slice(0, max).map((c) => (
        <li
          key={c.slug}
          className="inline-flex h-6 items-center rounded-full bg-accent-soft px-2.5 text-2xs font-medium text-accent-ink"
        >
          {c.name}
        </li>
      ))}
    </ul>
  );
}

function AuthorAvatar({ author, size }: { author: BlogAuthor; size: number }) {
  if (author.avatarUrl) {
    return (
      <img
        src={author.avatarUrl}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className="shrink-0 rounded-full bg-surface-2 object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full bg-surface-3 text-2xs font-semibold text-fg-muted"
      style={{ width: size, height: size }}
    >
      {author.name.charAt(0).toUpperCase()}
    </span>
  );
}

/** `Author · 3 Dec 2026 · 5 min read`. */
export function PostMeta({
  post,
  avatar = 22,
  className,
}: {
  post: Pick<BlogPostSummary, "author" | "publishedAt" | "readingMinutes">;
  avatar?: number;
  className?: string;
}) {
  const date = formatBlogDate(post.publishedAt);
  return (
    <div
      className={cn(
        "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-meta text-fg-subtle",
        className,
      )}
    >
      {post.author && (
        <>
          <span className="flex min-w-0 items-center gap-2">
            <AuthorAvatar author={post.author} size={avatar} />
            <span className="truncate font-medium text-fg-muted">{post.author.name}</span>
          </span>
          <span aria-hidden="true">·</span>
        </>
      )}
      {date && (
        <>
          <time dateTime={post.publishedAt} className="tabular-nums">
            {date}
          </time>
          <span aria-hidden="true">·</span>
        </>
      )}
      <span className="tabular-nums">{post.readingMinutes} min read</span>
    </div>
  );
}

/** Image header for a card, or a quiet typographic header when the post has no image. */
function CardMedia({
  post,
  width,
  eager = false,
  className,
}: {
  post: BlogPostSummary;
  width: number;
  eager?: boolean;
  className?: string;
}) {
  const image = post.featuredImage;
  return (
    <div
      className={cn(
        "relative aspect-[16/9] overflow-hidden rounded-tile bg-surface-2",
        "after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_0_0_0_1px_var(--line)]",
        className,
      )}
    >
      {image ? (
        <img
          src={blogImageUrl(image.url, width)}
          srcSet={blogImageSrcSet(image.url, width)}
          alt={image.alt}
          width={image.width ?? undefined}
          height={image.height ?? undefined}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          {...(eager ? { fetchPriority: "high" as const } : {})}
          className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02] motion-reduce:group-hover:scale-100"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex flex-col justify-end p-5"
          style={{
            background:
              "radial-gradient(120% 90% at 100% 0%, color-mix(in oklab, var(--accent) 28%, transparent), transparent 60%), radial-gradient(90% 80% at 0% 100%, color-mix(in oklab, var(--sky-c) 16%, transparent), transparent 55%), var(--surface-2)",
          }}
        >
          <span className="font-mono text-2xs tracking-wide text-fg-subtle uppercase">
            {post.categories[0]?.name ?? "Kesai blog"}
          </span>
          <span className="mt-1.5 line-clamp-2 text-lg leading-snug font-semibold tracking-[-0.02em] text-fg/90">
            {post.title}
          </span>
        </div>
      )}
    </div>
  );
}

export function BlogCard({
  post,
  headingLevel = 2,
}: {
  post: BlogPostSummary;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <article className="group relative flex min-w-0 flex-col">
      <CardMedia post={post} width={640} />
      <div className="mt-4 flex min-w-0 flex-1 flex-col">
        <CategoryPills categories={post.categories} />
        <Heading className="mt-2.5 text-lg leading-snug font-semibold tracking-[-0.02em] text-fg">
          <Link
            to="/blog/$slug"
            params={{ slug: post.slug }}
            className="rounded-[2px] after:absolute after:inset-0 after:content-[''] focus-visible:outline-none after:focus-visible:rounded-tile after:focus-visible:outline-2 after:focus-visible:outline-offset-4 after:focus-visible:outline-accent"
          >
            <span className="bg-[linear-gradient(currentColor,currentColor)] bg-[length:0%_1px] bg-left-bottom bg-no-repeat transition-[background-size] duration-300 ease-out group-hover:bg-[length:100%_1px]">
              {post.title}
            </span>
          </Link>
        </Heading>
        {post.excerpt && (
          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-fg-muted">{post.excerpt}</p>
        )}
        <PostMeta post={post} className="mt-auto pt-4" avatar={20} />
      </div>
    </article>
  );
}

export function FeaturedPost({ post }: { post: BlogPostSummary }) {
  return (
    <article className="group relative grid min-w-0 gap-6 rounded-stage bg-surface p-3 shadow-tile transition-[background-color,box-shadow] duration-200 hover:shadow-lift md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:items-center md:gap-10 md:p-4">
      <CardMedia post={post} width={760} eager className="rounded-card" />
      <div className="flex min-w-0 flex-col px-2 pb-3 md:px-0 md:py-4 md:pr-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-6 items-center rounded-full bg-primary px-2.5 text-2xs font-semibold text-primary-fg">
            Latest
          </span>
          <CategoryPills categories={post.categories} />
        </div>
        <h2 className="mt-4 text-[clamp(1.5rem,2.6vw,2.25rem)] leading-[1.1] font-semibold tracking-[-0.035em] text-fg">
          <Link
            to="/blog/$slug"
            params={{ slug: post.slug }}
            className="after:absolute after:inset-0 after:rounded-stage after:content-[''] focus-visible:outline-none after:focus-visible:outline-2 after:focus-visible:outline-offset-2 after:focus-visible:outline-accent"
          >
            {post.title}
          </Link>
        </h2>
        {post.excerpt && (
          <p className="mt-4 line-clamp-4 text-base leading-relaxed text-fg-muted">
            {post.excerpt}
          </p>
        )}
        <PostMeta post={post} className="mt-6" avatar={24} />
      </div>
    </article>
  );
}
