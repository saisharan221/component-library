import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";

interface Item {
  name: string;
  type: string;
  role: string;
  componentType: string;
}

interface Composed {
  type?: string;
  title?: string;
  description?: string;
  items?: string[];
}

const { selectItems, withComposedItems, MAX_ITEMS } = (await import(
  new URL("../pipeline/select.mjs", import.meta.url).href
)) as {
  selectItems: (
    lib: unknown,
    items: Item[],
    opts: { phase: "hero" | "full"; skip?: string[]; prefer?: string[] },
  ) => Item[];
  withComposedItems: (
    items: Item[],
    composed?: Record<string, Composed>,
  ) => (Item & { composedOf?: string[]; title?: string | null })[];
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

describe("withComposedItems", () => {
  const composed = {
    "date-range-picker": {
      type: "date-range-picker",
      title: "Date range picker",
      items: ["button", "calendar", "popover"],
    },
  };

  it("adds a composed demo as a typed demo item that knows what to install", () => {
    const all = withComposedItems(items, composed);
    expect(all).toHaveLength(items.length + 1);
    const added = all.at(-1);
    expect(added).toMatchObject({
      name: "date-range-picker",
      title: "Date range picker",
      role: "demo",
      type: "registry:example",
      componentType: "date-range-picker",
      composedOf: ["button", "calendar", "popover"],
    });
  });

  it("lets a real registry item of the same name win, and ignores incomplete entries", () => {
    const real = [...items, ui("date-range-picker", "date-range-picker")];
    expect(withComposedItems(real, composed)).toEqual(real);
    expect(withComposedItems(items, { a: { type: "chart" }, b: { items: ["x"] } })).toEqual(items);
    expect(withComposedItems(items)).toEqual(items);
  });

  it("selects a preferred composed demo in the full phase, even in a crowded registry", () => {
    const names = selectItems({}, withComposedItems(items, composed), {
      phase: "full",
      prefer: ["dialog", "date-range-picker"],
    }).map((it) => it.name);
    expect(names).toHaveLength(MAX_ITEMS);
    expect(names).toContain("date-range-picker");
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
      // A composed demo needs a type, the items it installs, and a demo to render.
      for (const [name, c] of Object.entries(override.composed ?? {}) as [string, Composed][]) {
        expect({
          name,
          type: typeof c.type,
          items: Array.isArray(c.items) && c.items.length > 0,
        }).toEqual({ name, type: "string", items: true });
        expect(Object.keys(override.demos ?? {})).toContain(name);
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
        "chart",
        "checkbox",
        "combobox",
        "command",
        "date-range-picker",
        "dialog",
        "dropdown-menu",
        "form",
        "native-select",
        "select",
        "sidebar",
        "slider",
        "sonner",
        "switch",
        "table",
        "tabs",
      ].sort(),
    );
    // The deprecated bare toast item would compete with sonner for the toast compare set.
    expect(shadcn.skip).toContain("toast");
  });
});
