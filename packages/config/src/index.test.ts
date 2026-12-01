import { describe, expect, it } from "bun:test";
import { buildPreviewUrl } from "./index.ts";

describe("@cc/config", () => {
  it("builds preview URLs within the configured origin", () => {
    expect(buildPreviewUrl("https://previews.example.com", "/magicui/button.html")).toBe(
      "https://previews.example.com/magicui/button.html",
    );
    expect(
      buildPreviewUrl("https://previews.example.com/", "magicui/button.html", { mode: "dark" }),
    ).toBe("https://previews.example.com/magicui/button.html?mode=dark");
  });

  it("rejects preview paths that escape the preview origin", () => {
    expect(() =>
      buildPreviewUrl("https://previews.example.com", "https://evil.example/payload.html"),
    ).toThrow(/Preview path must resolve within/);
    expect(() => buildPreviewUrl("https://previews.example.com", "javascript:alert(1)")).toThrow(
      /Preview path must resolve within/,
    );
  });
});
