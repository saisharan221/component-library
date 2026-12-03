import { describe, expect, it } from "bun:test";
import { blogImageSrcSet, blogImageUrl, formatBlogDate, wasUpdated } from "./blog.ts";

describe("blog helpers", () => {
  it("formats dates in UTC", () => {
    expect(formatBlogDate("2026-12-02T23:30:00.000Z")).toBe("2 Dec 2026");
    expect(formatBlogDate("nope")).toBeNull();
    expect(formatBlogDate(null)).toBeNull();
  });

  it("only flags updates made more than a day after publishing", () => {
    expect(wasUpdated("2026-12-01T10:00:00Z", "2026-12-01T20:00:00Z")).toBe(false);
    expect(wasUpdated("2026-12-01T10:00:00Z", "2026-12-03T10:00:00Z")).toBe(true);
  });

  it("resizes WordPress.com images and leaves other hosts alone", () => {
    expect(blogImageUrl("https://kesai.files.wordpress.com/2026/12/a.png", 800)).toBe(
      "https://kesai.files.wordpress.com/2026/12/a.png?w=800",
    );
    expect(blogImageUrl("https://i0.wp.com/x.test/a.png?ssl=1", 400)).toBe(
      "https://i0.wp.com/x.test/a.png?ssl=1&w=400",
    );
    expect(blogImageUrl("https://cms.example.com/a.png", 800)).toBe(
      "https://cms.example.com/a.png",
    );
    expect(blogImageSrcSet("https://kesai.files.wordpress.com/a.png", 400)).toBe(
      "https://kesai.files.wordpress.com/a.png?w=400 1x, https://kesai.files.wordpress.com/a.png?w=800 2x",
    );
    expect(blogImageSrcSet("https://cms.example.com/a.png", 400)).toBeUndefined();
  });
});
