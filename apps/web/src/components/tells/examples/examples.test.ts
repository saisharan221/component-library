import { describe, expect, test } from "bun:test";
import { TELLS } from "@cc/core/design-playbook";
import { EXAMPLES } from "./index.ts";

describe("tell examples", () => {
  test("every tell has an AI default and a fix", () => {
    const missing = TELLS.filter((t) => {
      const ex = EXAMPLES[t.id];
      return !ex?.slop.html.trim() || ex.fixed == null;
    }).map((t) => t.id);
    expect(missing).toEqual([]);
  });

  test("no example for a tell that doesn't exist", () => {
    const ids = new Set(TELLS.map((t) => t.id));
    expect(Object.keys(EXAMPLES).filter((id) => !ids.has(id))).toEqual([]);
  });

  test("AI defaults are static markup: no scripts, handlers or remote assets", () => {
    for (const [id, ex] of Object.entries(EXAMPLES)) {
      const all = ex.slop.html + (ex.slop.css ?? "");
      expect({ id, bad: /<script|\son\w+=|url\(|<img|<link|<iframe/i.test(all) }).toEqual({
        id,
        bad: false,
      });
    }
  });
});
