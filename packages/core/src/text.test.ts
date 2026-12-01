import { describe, expect, it } from "bun:test";
import { compactNumber, humanizeSlug, stripEmoji, typeLabel } from "./text.ts";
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
