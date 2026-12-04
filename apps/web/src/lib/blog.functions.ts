// Client-safe server functions for the `/blog` routes. The WordPress client is only referenced
// inside handlers, which the Start compiler strips from the client bundle (RPC stubs remain).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  type BlogDetailData,
  type BlogIndexData,
  getBlogPost,
  listBlogPosts,
} from "./wordpress.server.ts";

const categorySchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(120)
  .regex(/^[a-z0-9-]+$/);

export const fetchBlogIndex = createServerFn({ method: "GET" })
  .validator(
    z.object({
      page: z.number().int().min(1).max(1000).optional(),
      category: categorySchema.optional(),
    }),
  )
  .handler(
    ({ data }): Promise<BlogIndexData> =>
      listBlogPosts({ page: data.page ?? 1, category: data.category }),
  );

export const fetchBlogPost = createServerFn({ method: "GET" })
  .validator(
    z.object({
      slug: z
        .string()
        .trim()
        .min(1)
        .max(200)
        .regex(/^[a-z0-9-]+$/i),
    }),
  )
  .handler(({ data }): Promise<BlogDetailData> => getBlogPost(data.slug));

/** The two newest posts with a cover, trimmed to what the header's Resources menu shows. Posts
 *  without a cover are skipped: a finished article has one, and an empty card would only advertise
 *  a draft or a leftover. Loaded on intent, not on every page, so a slow CMS never delays
 *  navigation. */
export interface LatestPost {
  slug: string;
  title: string;
  readingMinutes: number;
  image: { url: string; alt: string };
}

export const fetchLatestPosts = createServerFn({ method: "GET" }).handler(
  async (): Promise<LatestPost[]> => {
    const index = await listBlogPosts({ page: 1, perPage: 8 });
    return index.posts
      .flatMap((post) =>
        post.featuredImage
          ? [
              {
                slug: post.slug,
                title: post.title,
                readingMinutes: post.readingMinutes,
                image: { url: post.featuredImage.url, alt: post.featuredImage.alt },
              },
            ]
          : [],
      )
      .slice(0, 2);
  },
);
