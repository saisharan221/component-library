import { describe, expect, it } from "bun:test";
import { seo } from "./seo.ts";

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
});
