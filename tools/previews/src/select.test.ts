import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";

interface Item {
  name: string;
  type: string;
  role: string;
  componentType: string;
}

const { selectItems, MAX_ITEMS } = (await import(
  new URL("../pipeline/select.mjs", import.meta.url).href
)) as {
  selectItems: (
    lib: unknown,
    items: Item[],
    opts: { phase: "hero" | "full"; skip?: string[]; prefer?: string[] },
  ) => Item[];
  MAX_ITEMS: number;
};

const ui = (name: string, componentType: string): Item => ({
  name,
  type: "registry:ui",
  role: "ui",
  componentType,
});

// A shadcn-like registry: only bare ui items, more of them than MAX_ITEMS, with the
// components that have hand-written demos late in the list.
const filler = Array.from({ length: 40 }, (_, i) => ui(`thing-${i}`, `type-${i}`));
const items = [
  ui("button", "button"),
  ui("alert-dialog", "dialog"),
  ...filler,
  ui("dialog", "dialog"),
  ui("table", "data-table"),
  ui("form", "form"),
  ui("select", "select"),
];

describe("selectItems prefer", () => {
  it("drops late items without prefer (the bug prefer fixes)", () => {
    const names = selectItems({}, items, { phase: "full" }).map((it) => it.name);
    expect(names).toHaveLength(MAX_ITEMS);
    expect(names).not.toContain("table");
    expect(names).not.toContain("form");
  });

  it("always includes preferred items in the full phase, within MAX_ITEMS", () => {
    const prefer = ["dialog", "table", "form", "select", "not-in-registry"];
    const names = selectItems({}, items, { phase: "full", prefer }).map((it) => it.name);
    expect(names).toHaveLength(MAX_ITEMS);
    for (const name of ["dialog", "table", "form", "select"]) expect(names).toContain(name);
    expect(names).not.toContain("not-in-registry");
    // The hero pick still leads; preferred items come right after it.
    expect(names.slice(0, 5)).toEqual(["button", "dialog", "table", "form", "select"]);
  });

  it("still honours skip, and leaves the hero phase alone", () => {
    const full = selectItems({}, items, { phase: "full", prefer: ["table"], skip: ["table"] });
    expect(full.map((it) => it.name)).not.toContain("table");
    const hero = selectItems({}, items, { phase: "hero", prefer: ["table", "form"] });
    expect(hero.map((it) => it.name)).toEqual(["button"]);
  });
});

describe("overrides", () => {
  const dir = new URL("../overrides/", import.meta.url).pathname;
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    it(`${file} is valid and every demo has a default export`, () => {
      const override = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
      for (const [name, source] of Object.entries(override.demos ?? {})) {
        expect(typeof source).toBe("string");
        expect({ name, ok: /export\s+default\s+function/.test(source as string) }).toEqual({
          name,
          ok: true,
        });
      }
      for (const key of ["setupItems", "extraDeps", "skip"]) {
        if (key in override) expect(Array.isArray(override[key])).toBe(true);
      }
    });
  }

  it("gives shadcn a demo for every core compare type", () => {
    const shadcn = JSON.parse(fs.readFileSync(path.join(dir, "shadcn.json"), "utf8"));
    expect(Object.keys(shadcn.demos).sort()).toEqual(
      [
        "accordion",
        "badge",
        "button",
        "calendar",
        "checkbox",
        "combobox",
        "dialog",
        "form",
        "native-select",
        "select",
        "slider",
        "switch",
        "table",
        "tabs",
      ].sort(),
    );
  });
});
