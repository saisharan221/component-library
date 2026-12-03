import { describe, expect, it } from "bun:test";
import { heroSubtitle } from "./Hero.tsx";

describe("hero subtitle", () => {
  it("separates live previews from the indexed catalog", () => {
    expect(heroSubtitle({ previewCount: 1240, previewLibraryCount: 8, libraryCount: 637 })).toBe(
      "1,240 live previews from 8 libraries, plus 637 indexed. Pick the one that doesn't look like everyone else's, and let your agent install it.",
    );
  });

  it("never claims previews before any exist", () => {
    const text = heroSubtitle({ previewCount: 0, previewLibraryCount: 0, libraryCount: 637 });
    expect(text).toBe(
      "637 open-source UI libraries indexed, in one place. Browse free without an account.",
    );
    expect(text).not.toContain("live");
  });

  it("falls back cleanly on an empty catalog and never says 'no signup'", () => {
    const text = heroSubtitle({ previewCount: 0, previewLibraryCount: 0, libraryCount: 0 });
    expect(text).toBe(
      "Live previews from open-source UI libraries, in one place. Browse free without an account.",
    );
    for (const counts of [
      { previewCount: 5, previewLibraryCount: 1, libraryCount: 1 },
      { previewCount: 0, previewLibraryCount: 0, libraryCount: 3 },
    ]) {
      expect(heroSubtitle(counts).toLowerCase()).not.toContain("no signup");
    }
  });
});
