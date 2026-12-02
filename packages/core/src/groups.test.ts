import { describe, expect, it } from "bun:test";
import { groupTypes, LEAD_TYPES, TYPE_GROUPS, typeGroup } from "./groups.ts";
import { TYPES } from "./taxonomy.ts";

describe("groups", () => {
  it("puts every known type in exactly one group", () => {
    const all = TYPE_GROUPS.flatMap((g) => g.types);
    expect(new Set(all).size).toBe(all.length);
    expect(new Set(all)).toEqual(new Set<string>(TYPES));
    for (const t of LEAD_TYPES) expect(typeGroup(t)).not.toBe("other");
  });

  it("files form and calendar under forms and leads with them", () => {
    expect(typeGroup("form")).toBe("forms");
    expect(typeGroup("calendar")).toBe("forms");
    expect(LEAD_TYPES).toEqual(
      expect.arrayContaining(["form", "calendar", "dialog", "data-table"]),
    );
    expect(new Set(LEAD_TYPES).size).toBe(LEAD_TYPES.length);
  });

  it("looks up groups safely", () => {
    expect(typeGroup("dialog")).toBe("overlays");
    expect(typeGroup("constructor")).toBe("other");
  });

  it("groups items in group order and collects the rest under More", () => {
    const grouped = groupTypes([
      { type: "toast" },
      { type: "button" },
      { type: "weird" },
      { type: "dialog" },
    ]);
    expect(grouped.map((g) => g.group.id)).toEqual(["forms", "overlays", "more"]);
    expect(grouped[1]?.items.map((i) => i.type)).toEqual(["dialog", "toast"]);
    expect(grouped[2]?.group.types).toEqual(["weird"]);
    expect(groupTypes([])).toEqual([]);
  });
});
