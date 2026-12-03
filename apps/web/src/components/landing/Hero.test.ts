import { describe, expect, it } from "bun:test";
import { heroSubtitle } from "./Hero.tsx";

describe("hero subtitle", () => {
  it("leads with the pain and stays short, without totals", () => {
    const text = heroSubtitle({ previewCount: 1240, previewLibraryCount: 8, libraryCount: 637 });
    expect(text).toBe(
      "AI agents reach for the same defaults. Compare real components live, and let yours install the one you'd pick.",
    );
    expect(text).not.toMatch(/\d/);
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
