import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { TELLS } from "@cc/core/design-playbook";
import {
  BENCH,
  benchShot,
  benchShotPhone,
  buildSrc,
  DEMOS,
  demoShot,
  PALETTE_DEMO,
  SPECIMENS,
} from "./design-bench.ts";

const PUBLIC = join(import.meta.dir, "../../public");

describe("/design content", () => {
  test("the live builds are the agents' files, changed only in how fonts load", () => {
    const RUN = join(import.meta.dir, "../../../../tools/design/eval/runs/2026-12-04");
    const fontLinks =
      /<link\b[^>]*\bhref="https:\/\/fonts\.(?:googleapis|gstatic)\.com[^"]*"[^>]*>\s*/g;
    const inlined = /<style data-fonts="[^"]*">[\s\S]*?<\/style>\n/;
    for (const b of BENCH)
      for (const arm of ["baseline", "kesai"] as const) {
        const published = readFileSync(join(PUBLIC, buildSrc(b.id, arm)), "utf8");
        const original = readFileSync(join(RUN, arm, `${b.id}.html`), "utf8");
        expect(published).not.toContain("fonts.googleapis.com");
        expect(published.replace(inlined, "")).toBe(original.replace(fontLinks, ""));
      }
  });

  test("prompt-only builds are the 3 Dec run's, byte for byte", () => {
    const runs = join(import.meta.dir, "../../../../tools/design/eval/runs");
    for (const b of BENCH)
      expect(readFileSync(join(runs, "2026-12-04/baseline", `${b.id}.html`), "utf8")).toBe(
        readFileSync(join(runs, "2026-12-03/baseline", `${b.id}.html`), "utf8"),
      );
  });

  test("every screenshot and specimen ships with the page", () => {
    for (const b of BENCH)
      for (const arm of ["baseline", "kesai"] as const)
        for (const shot of [benchShot(b.id, arm), benchShotPhone(b.id, arm), buildSrc(b.id, arm)])
          expect(existsSync(join(PUBLIC, shot))).toBe(true);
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

  test("the palette demo ships, loads nothing remote and only takes known palettes from its parent", () => {
    const html = readFileSync(join(PUBLIC, PALETTE_DEMO.src), "utf8");
    expect(html).not.toMatch(/(?:src|href)="https?:\/\//);
    expect(html).not.toContain("fonts.googleapis.com");
    expect(html).toContain("e.source===parent");
    for (const p of PALETTE_DEMO.palettes) expect(html).toContain(`"${p.id}":"${p.swatch}"`);
    for (const f of Object.values(PALETTE_DEMO.poster))
      expect(existsSync(join(PUBLIC, f))).toBe(true);
  });
});
