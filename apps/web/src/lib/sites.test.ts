import { describe, expect, it } from "bun:test";
import { cropStyle } from "../components/sites/SeenIn.tsx";
import { captureDate, shortUrl, sitePath } from "./sites.ts";

describe("sites helpers", () => {
  it("builds page and part deep links", () => {
    expect(sitePath("grafana")).toBe("/sites/grafana");
    expect(sitePath("grafana", "dashboard/time-range-picker")).toBe(
      "/sites/grafana?part=dashboard%2Ftime-range-picker",
    );
  });

  it("formats capture dates the same everywhere (UTC)", () => {
    expect(captureDate("2026-12-03T23:30:00.000Z")).toBe("3 Dec 2026");
    expect(captureDate("not a date")).toBe("");
  });

  it("shortens source URLs for credits", () => {
    expect(shortUrl("https://www.gov.uk/learn-to-drive-a-car")).toBe("gov.uk/learn-to-drive-a-car");
    expect(shortUrl("https://play.grafana.org/")).toBe("play.grafana.org");
    expect(shortUrl("https://x.test/a-very-long-path/that-keeps-going/on-and-on")).toMatch(/…$/);
  });
});

describe("cropStyle", () => {
  const pct = (v: string) => Number.parseFloat(v);

  it("centres the part in the 16:10 frame", () => {
    const style = cropStyle({ x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, 1440, 900);
    const width = pct(style.width);
    // The part's centre (0.5, 0.5 of the image) lands on the frame's centre.
    expect(pct(style.left) + width * 0.5).toBeCloseTo(50, 5);
  });

  it("never zooms past the cap, so tiny controls keep some context", () => {
    const tiny = cropStyle({ x: 0.5, y: 0.5, w: 0.005, h: 0.005 }, 1440, 900);
    expect(pct(tiny.width)).toBeLessThanOrEqual(900.0001);
  });
});
