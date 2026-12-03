import { describe, expect, it } from "bun:test";
import { activeType, sidebarTypes } from "./CatalogSidebar.tsx";

const types = [
  { type: "button", label: "Button", previewCount: 275, compareCount: 16 },
  { type: "kanban", label: "Kanban", previewCount: 4, compareCount: 0 },
  { type: "hero", label: "Hero", previewCount: 0, compareCount: 6 },
];

describe("sidebarTypes", () => {
  it("lists compared types with their library count on /compare", () => {
    expect(sidebarTypes("compare", types)).toEqual([
      { type: "button", label: "Button", count: 16 },
      { type: "hero", label: "Hero", count: 6 },
    ]);
  });

  it("lists previewed types with their preview count on /components", () => {
    expect(sidebarTypes("components", types)).toEqual([
      { type: "button", label: "Button", count: 275 },
      { type: "kanban", label: "Kanban", count: 4 },
    ]);
  });
});

describe("activeType", () => {
  it("reads the type from the path", () => {
    expect(activeType("compare", "/compare/date-picker")).toBe("date-picker");
    expect(activeType("components", "/components/button/")).toBe("button");
  });

  it("is null on the hub, on other sections and on bad encoding", () => {
    expect(activeType("compare", "/compare")).toBeNull();
    expect(activeType("compare", "/compare/")).toBeNull();
    expect(activeType("compare", "/components/button")).toBeNull();
    expect(activeType("compare", "/compare/%E0%A4%A")).toBeNull();
  });
});
