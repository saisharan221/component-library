import { describe, expect, it } from "bun:test";
import {
  classifyRole,
  classifyType,
  isCompareExcluded,
  isComponentType,
  isIconPackLibrary,
  TYPE_RULES,
  TYPES,
} from "./taxonomy.ts";

describe("classifyType", () => {
  it("maps names to canonical types, specific before generic", () => {
    expect(classifyType({ name: "date-picker-demo" })).toBe("date-picker");
    expect(classifyType({ name: "date-range-picker" })).toBe("date-range-picker");
    expect(classifyType({ name: "sonner-demo" })).toBe("toast");
    expect(classifyType({ name: "cmdk" })).toBe("command-menu");
    expect(classifyType({ name: "modal" })).toBe("dialog");
    expect(classifyType({ name: "field-counter" })).toBe("other");
    expect(classifyType({ name: "spinner" })).toBe("loader");
    expect(classifyType({ name: "input-otp" })).toBe("otp-input");
    expect(classifyType({ name: "multi-select" })).toBe("combobox");
  });

  it("classifies whole forms as form without stealing specific form controls", () => {
    for (const name of [
      "form",
      "form-demo",
      "login-form",
      "signup-form",
      "contact-form",
      "profile-form",
      "forms",
    ]) {
      expect(classifyType({ name })).toBe("form");
    }
    expect(classifyType({ name: "fancy-thing", title: "Login form" })).toBe("form");
    // Controls keep their own type even when "form" is in the name.
    expect(classifyType({ name: "input" })).toBe("input");
    expect(classifyType({ name: "form-input" })).toBe("input");
    expect(classifyType({ name: "form-textarea" })).toBe("textarea");
    expect(classifyType({ name: "form-date-picker" })).toBe("date-picker");
    expect(classifyType({ name: "form-select" })).toBe("select");
    expect(classifyType({ name: "form-checkbox" })).toBe("checkbox");
    expect(classifyType({ name: "submit-form-button" })).toBe("button");
    expect(classifyType({ name: "button-demo" })).toBe("button");
    expect(classifyType({ name: "date-picker" })).toBe("date-picker");
    expect(classifyType({ name: "file-upload-form" })).toBe("file-upload");
    expect(classifyType({ name: "otp-form" })).toBe("otp-input");
    // Whole words only.
    expect(classifyType({ name: "transform-card" })).toBe("card");
    expect(classifyType({ name: "platform" })).toBe("other");
  });

  it("gives date range pickers their own type, ahead of single date pickers", () => {
    for (const name of [
      "date-range-picker",
      "date-range-picker-demo",
      "date-picker-with-range",
      "daterangepicker",
      "range-date-picker",
    ]) {
      expect(classifyType({ name })).toBe("date-range-picker");
    }
    expect(classifyType({ name: "picker", title: "Date range" })).toBe("date-range-picker");
    // Single dates, calendars and other range controls keep their type.
    expect(classifyType({ name: "date-picker" })).toBe("date-picker");
    expect(classifyType({ name: "date-picker-demo" })).toBe("date-picker");
    expect(classifyType({ name: "date-time-picker" })).toBe("date-picker");
    expect(classifyType({ name: "range-slider" })).toBe("slider");
  });

  it("classifies the six app-shell types", () => {
    expect(classifyType({ name: "sidebar-07" })).toBe("sidebar");
    expect(classifyType({ name: "app-sidebar" })).toBe("sidebar");
    expect(classifyType({ name: "command-demo" })).toBe("command-menu");
    expect(classifyType({ name: "command-dialog" })).toBe("command-menu");
    expect(classifyType({ name: "chart-bar-default" })).toBe("chart");
    expect(classifyType({ name: "dropdown-menu-demo" })).toBe("dropdown-menu");
    expect(classifyType({ name: "sonner-demo" })).toBe("toast");
  });

  it("matches whole words only", () => {
    expect(classifyType({ name: "tablet-frame" })).toBe("other");
    expect(classifyType({ name: "badger" })).toBe("other");
  });

  it("keeps hero video lightboxes out of dialog and standalone SVG icons out of component types", () => {
    expect(classifyType({ name: "hero-video-dialog-demo", title: "Hero Video Dialog" })).toBe(
      "hero",
    );
    expect(classifyType({ name: "hero-video-dialog" })).toBe("hero");
    expect(
      classifyType({
        name: "icons-hugeicons-chart-bar-decreasing",
        title: "Chart Bar Decreasing Icon",
      }),
    ).toBe("other");
    expect(classifyType({ name: "calendar-icon" })).toBe("other");
    // Real icon buttons still classify as button.
    expect(classifyType({ name: "icon-button", title: "Icon Button" })).toBe("button");
  });

  it("excludes pure icon and logo packs from component comparisons without affecting mixed UI libraries", () => {
    expect(isIconPackLibrary("lucide-animated")).toBe(true);
    expect(isIconPackLibrary("coolicons")).toBe(true);
    expect(isIconPackLibrary("animateicons")).toBe(true);
    expect(isIconPackLibrary("logoforge")).toBe(true);
    expect(isIconPackLibrary("animate-ui")).toBe(false);
    expect(isIconPackLibrary("motion-lexicon")).toBe(false);

    expect(
      isCompareExcluded(
        { name: "chart-bar-decreasing", title: "Chart bar decreasing" },
        "chart",
        "lucide-animated",
      ),
    ).toBe(true);
    expect(isCompareExcluded({ name: "modal", title: "Modal" }, "dialog", "coolicons")).toBe(true);
    expect(
      isCompareExcluded({ name: "hu-chart-line", title: "Chart line" }, "chart", "animateicons"),
    ).toBe(true);
    expect(isCompareExcluded({ name: "hero-video-dialog-demo" }, "dialog", "magicui")).toBe(true);
    expect(
      isCompareExcluded(
        { name: "area-chart-01", title: "Area chart" },
        "chart",
        "shadcn-dashboard",
      ),
    ).toBe(false);
    expect(isCompareExcluded({ name: "buttons-theme-toggler" }, "button", "animate-ui")).toBe(
      false,
    );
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
