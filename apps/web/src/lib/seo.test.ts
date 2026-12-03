import { describe, expect, it } from "bun:test";
import { blogPostingJsonLd, seo } from "./seo.ts";

describe("seo", () => {
  it("emits Open Graph and a large Twitter card with the static share image", () => {
    const { meta } = seo({
      siteUrl: "https://kesai.dev",
      siteName: "Kesai",
      title: "Kesai",
      description: "Every component, compared side by side across libraries.",
      path: "/",
    });
    const value = (key: string) =>
      meta.find((entry) => entry.property === key || entry.name === key)?.content;
    expect(value("og:title")).toBe("Kesai");
    expect(value("og:description")).toBe(
      "Every component, compared side by side across libraries.",
    );
    expect(value("og:image")).toBe("https://kesai.dev/og.png");
    expect(value("og:url")).toBe("https://kesai.dev/");
    expect(value("og:type")).toBe("website");
    expect(value("twitter:card")).toBe("summary_large_image");
    expect(value("twitter:image")).toBe("https://kesai.dev/og.png");
  });

  it("emits article metadata and the article's own image for blog posts", () => {
    const { meta } = seo({
      siteUrl: "https://kesai.dev",
      siteName: "Kesai",
      title: "Radix vs React Aria",
      path: "/blog/radix-vs-react-aria",
      image: "https://kesai.files.wordpress.com/a.png",
      imageWidth: 1600,
      imageHeight: 900,
      type: "article",
      article: {
        publishedTime: "2026-12-01T10:00:00.000Z",
        modifiedTime: "2026-12-03T10:00:00.000Z",
        tags: ["react"],
      },
    });
    const value = (key: string) =>
      meta.find((entry) => entry.property === key || entry.name === key)?.content;
    expect(value("og:type")).toBe("article");
    expect(value("og:image")).toBe("https://kesai.files.wordpress.com/a.png");
    expect(value("og:image:width")).toBe("1600");
    expect(value("article:published_time")).toBe("2026-12-01T10:00:00.000Z");
    expect(value("article:modified_time")).toBe("2026-12-03T10:00:00.000Z");
    expect(value("article:tag")).toBe("react");
  });

  it("omits image dimensions for a custom image of unknown size", () => {
    const { meta } = seo({
      siteUrl: "https://kesai.dev",
      siteName: "Kesai",
      title: "Post",
      image: "https://x.test/a.png",
    });
    expect(meta.some((m) => m.property === "og:image:width")).toBe(false);
  });
});

describe("blogPostingJsonLd", () => {
  it("describes the article, its author and the publisher", () => {
    const ld = blogPostingJsonLd("https://kesai.dev", {
      title: "Radix vs React Aria",
      path: "/blog/radix-vs-react-aria",
      description: "Which dialog is lighter?",
      image: "https://kesai.files.wordpress.com/a.png",
      publishedAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-03T10:00:00.000Z",
      authorName: "Sai",
      section: "Benchmarks",
      keywords: ["react", "dialog"],
      siteName: "Kesai",
    });
    expect(ld["@type"]).toBe("BlogPosting");
    expect(ld.url).toBe("https://kesai.dev/blog/radix-vs-react-aria");
    expect(ld.datePublished).toBe("2026-12-01T10:00:00.000Z");
    expect(ld.dateModified).toBe("2026-12-03T10:00:00.000Z");
    expect(ld.author).toEqual({ "@type": "Person", name: "Sai" });
    expect(ld.image).toEqual(["https://kesai.files.wordpress.com/a.png"]);
    expect(ld.keywords).toBe("react, dialog");
    expect((ld.publisher as { name: string }).name).toBe("Kesai");
  });
});
