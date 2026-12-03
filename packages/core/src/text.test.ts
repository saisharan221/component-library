import { describe, expect, it } from "bun:test";
import {
  capText,
  compactNumber,
  displayTitle,
  domainOf,
  humanizeSlug,
  stripEmoji,
  type TitledItem,
  typeLabel,
  uniqueTitle,
  uniqueTitles,
} from "./text.ts";
import { compareSearchSchema } from "./types.ts";

describe("@cc/core", () => {
  it("formats component type labels cleanly", () => {
    expect(typeLabel("date-picker")).toBe("Date picker");
    expect(typeLabel("otp-input")).toBe("OTP input");
    expect(typeLabel("accordion")).toBe("Accordion");
    expect(typeLabel("constructor")).toBe("Constructor");
    expect(typeLabel("toString")).toBe("ToString");
    expect(typeLabel("__proto__")).toBe("__proto__");
  });

  it("humanizes demo slugs and formats compact counts", () => {
    expect(humanizeSlug("date-picker-demo-2")).toBe("Date picker");
    expect(compactNumber(950)).toBe("950");
    expect(compactNumber(1250)).toBe("1.3K");
    expect(compactNumber(14_200)).toBe("14K");
  });

  it("strips decorative emoji from descriptions", () => {
    expect(stripEmoji("✨ Beautiful   UI components 🚀")).toBe("Beautiful UI components");
  });

  it("validates compare search params with safe defaults", () => {
    expect(compareSearchSchema.parse({})).toEqual({
      view: "desktop",
      mode: "light",
      filter: "all",
      only: false,
    });
    expect(compareSearchSchema.parse({ view: "phone", mode: "dark", only: true })).toEqual({
      view: "phone",
      mode: "dark",
      filter: "all",
      only: true,
    });
  });
});

describe("display titles", () => {
  it("turns registry titles and slugs into readable names", () => {
    expect(displayTitle("DatePicker 1", "date-picker-1")).toBe("Date picker");
    expect(displayTitle("P date picker 1", "p-date-picker-1")).toBe("Date picker");
    expect(displayTitle(null, "hyper-text-demo")).toBe("Hyper text");
    expect(displayTitle("date-picker-demo", "date-picker-demo")).toBe("Date picker");
    expect(displayTitle("TanStack Table", "x")).toBe("TanStack Table");
    // "Sidebar" is a word in its own right, not two glued ones.
    expect(displayTitle("Sidebar", "sidebar")).toBe("Sidebar");
    expect(displayTitle(null, "app-sidebar")).toBe("App sidebar");
    expect(displayTitle("Combobox demo", "combobox-demo")).toBe("Combobox");
    expect(displayTitle("constructor", "x")).toBe("Constructor");
  });
});

describe("capText / domainOf", () => {
  it("caps text on a word boundary", () => {
    expect(capText("short", 60)).toBe("short");
    const out = capText("one two three four five six seven eight nine ten eleven twelve", 30);
    expect(out.length).toBeLessThanOrEqual(30);
    expect(out.endsWith("…")).toBe(true);
    expect(out).not.toMatch(/\s…$/);
  });

  it("extracts domains", () => {
    expect(domainOf("https://www.magicui.design/docs")).toBe("magicui.design");
    expect(domainOf("not a url")).toBe("not a url");
  });
});

describe("uniqueTitles", () => {
  const item = (
    id: string,
    title: string,
    library: string,
    componentType = "button",
  ): TitledItem => ({
    id,
    item: id.split("/")[1] ?? id,
    title,
    componentType,
    credit: { library },
  });

  it("adds only as much as needed to make titles unique", () => {
    const items = [
      item("a/button", "Button", "A"),
      item("b/button", "Button", "B"),
      item("b/date-picker", "Picker", "B", "date-picker"),
      item("b/picker", "Picker", "B", "select"),
      item("b/fancy_glow", "Glow", "B"),
      item("b/other_glow", "Glow", "B"),
    ];
    const titles = uniqueTitles(items);
    expect(titles.get("a/button")).toBe("Button by A");
    expect(titles.get("b/date-picker")).toBe("Picker (Date picker) by B");
    expect(titles.get("b/picker")).toBe("Picker (Select) by B");
    expect(titles.get("b/fancy_glow")).toBe("Glow glow by B");
    expect(titles.get("b/other_glow")).toBe("Glow glow by B 2");
    expect(new Set(titles.values()).size).toBe(items.length);
    expect(uniqueTitle(items[0] as TitledItem, items)).toBe("Button by A");
  });

  it("caps long titles at 60 characters", () => {
    const long = "An extraordinarily long component title that keeps going and going";
    const title = uniqueTitles([item("a/x", long, "Lib")]).get("a/x") ?? "";
    expect(title.length).toBeLessThanOrEqual(60);
    expect(title.endsWith("…")).toBe(true);
  });
});
