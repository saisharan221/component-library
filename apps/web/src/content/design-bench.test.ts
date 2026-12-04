import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { TELLS } from "@cc/core/design-playbook";
import { BENCH, benchShot, DEMOS, demoShot, SPECIMENS } from "./design-bench.ts";

const PUBLIC = join(import.meta.dir, "../../public");

describe("/design content", () => {
  test("the 'after' image is the arm the blind judge ranked first", () => {
    for (const b of BENCH) {
      expect(b.rank[b.best]).toBe(1);
      expect(b.rank.baseline).toBeGreaterThan(1);
    }
  });

  test("every screenshot and specimen ships with the page", () => {
    for (const b of BENCH)
      for (const arm of ["baseline", "playbook", "playbook-refs"] as const)
        expect(existsSync(join(PUBLIC, benchShot(b.id, arm)))).toBe(true);
    for (const s of Object.values(SPECIMENS)) expect(existsSync(join(PUBLIC, s.src))).toBe(true);
  });

  test("specimens illustrate real tells and name only checks that exist on them", () => {
    const ids = new Set(TELLS.map((t) => t.id));
    for (const [tell, s] of Object.entries(SPECIMENS)) {
      expect(ids.has(tell)).toBe(true);
      expect(s.flagged).toMatch(/Flagged: /);
    }
  });

  test("every demo is a real tell with both versions rendered", () => {
    const ids = new Set(TELLS.map((t) => t.id));
    for (const id of DEMOS) {
      expect(ids.has(id)).toBe(true);
      for (const side of ["slop", "fixed"] as const)
        expect(existsSync(join(PUBLIC, demoShot(id, side)))).toBe(true);
    }
  });
});
