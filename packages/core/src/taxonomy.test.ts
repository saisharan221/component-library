import { describe, expect, it } from "bun:test";
import { classifyRole, classifyType, isComponentType, TYPE_RULES, TYPES } from "./taxonomy.ts";

describe("classifyType", () => {
  it("maps names to canonical types, specific before generic", () => {
    expect(classifyType({ name: "date-picker-demo" })).toBe("date-picker");
    expect(classifyType({ name: "date-range-picker" })).toBe("date-picker");
    expect(classifyType({ name: "sonner-demo" })).toBe("toast");
    expect(classifyType({ name: "cmdk" })).toBe("command-menu");
    expect(classifyType({ name: "modal" })).toBe("dialog");
    expect(classifyType({ name: "field-counter" })).toBe("other");
    expect(classifyType({ name: "spinner" })).toBe("loader");
    expect(classifyType({ name: "input-otp" })).toBe("otp-input");
    expect(classifyType({ name: "multi-select" })).toBe("combobox");
  });

  it("matches whole words only", () => {
    expect(classifyType({ name: "tablet-frame" })).toBe("other");
    expect(classifyType({ name: "badger" })).toBe("other");
  });

  it("prefers the name over the title, then falls back to the title", () => {
    expect(classifyType({ name: "toast", title: "Data table" })).toBe("toast");
    expect(classifyType({ name: "fancy-thing", title: "Shiny button" })).toBe("button");
    expect(classifyType({ name: "fancy-thing", title: null })).toBe("other");
  });

  it("is safe against prototype keys", () => {
    expect(classifyType({ name: "constructor" })).toBe("other");
    expect(classifyType({ name: "__proto__" })).toBe("other");
    expect(isComponentType("toString")).toBe(false);
    expect(isComponentType("dialog")).toBe(true);
  });

  it("has a rule for every type and no unknown types", () => {
    const ruled = new Set(TYPE_RULES.map(([type]) => type));
    for (const type of TYPES) expect(ruled.has(type)).toBe(true);
    expect(ruled.size).toBe(TYPES.length);
  });
});

describe("classifyRole", () => {
  it("detects demos, styles, blocks and ui", () => {
    expect(classifyRole({ name: "button-demo", type: "registry:ui" })).toBe("demo");
    expect(classifyRole({ name: "x", type: "registry:example" })).toBe("demo");
    expect(classifyRole({ name: "example-card" })).toBe("demo");
    expect(classifyRole({ name: "foundation", type: "registry:style" })).toBe("style");
    expect(classifyRole({ name: "theme" })).toBe("style");
    expect(classifyRole({ name: "hero-1", type: "registry:block" })).toBe("block");
    expect(classifyRole({ name: "dialog", type: "registry:ui" })).toBe("ui");
    expect(classifyRole({ name: "use-thing", type: "registry:hook" })).toBe("other");
    expect(classifyRole({})).toBe("other");
  });
});
