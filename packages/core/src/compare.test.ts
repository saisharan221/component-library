import { describe, expect, it } from "bun:test";
import {
  FRAME_HEIGHT,
  factsLine,
  MIN_STAGE,
  plural,
  THUMB_CAPTURE_WIDTH,
  VIEW_WIDTH,
} from "./compare.ts";

const facts = (primitives: string[], packages: string[], filesAdded: number) => ({
  primitives,
  engines: [],
  packages,
  versions: {},
  filesAdded,
});

describe("compare", () => {
  it("exposes stable sizing constants", () => {
    expect(VIEW_WIDTH).toEqual({ desktop: 768, phone: 390 });
    expect(THUMB_CAPTURE_WIDTH).toBe(1024);
    expect(FRAME_HEIGHT).toBe(760);
    expect(MIN_STAGE).toBe(180);
  });

  it("pluralises", () => {
    expect(plural(1, "file")).toBe("1 file");
    expect(plural(0, "file")).toBe("0 files");
  });

  it("summarises facts", () => {
    expect(
      factsLine({ adapter: "registry", facts: facts(["Radix", "cmdk"], ["a", "b"], 3) }),
    ).toEqual(["Radix + cmdk", "3 files", "2 packages"]);
    expect(factsLine({ adapter: "html", facts: facts([], [], 0) })).toEqual([
      "No JavaScript",
      "0 packages",
    ]);
    expect(factsLine({ adapter: "npm", facts: facts([], ["x"], 1) })).toEqual([
      "No headless library",
      "1 file",
      "1 package",
    ]);
  });
});
