import { describe, expect, it } from "bun:test";
import { viewFor } from "../components/sites/SpotlightViewer.tsx";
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

describe("spotlight zoom", () => {
  const frame = 16 / 10;
  const image = 1440 / 900;

  it("fits the whole screen when nothing is selected", () => {
    const v = viewFor(null, image, frame, 1440, 700);
    expect(v.zoom).toBe(1);
    expect(v.x).toBeCloseTo(0, 6);
    expect(v.y).toBeCloseTo(0, 6);
  });

  it("zooms toward a small part but never past 1.5× its real size", () => {
    const v = viewFor({ x: 0.5, y: 0.5, w: 0.02, h: 0.02 }, image, frame, 1440, 700);
    // 1.5 × 1440 real px shown in a 700 px frame.
    expect(v.zoom).toBeCloseTo((1.5 * 1440) / 700, 6);
  });

  it("keeps the image covering the frame for a part at the edge", () => {
    const v = viewFor({ x: 0.9, y: 0.0, w: 0.1, h: 0.2 }, image, frame, 1440, 700);
    expect(v.x).toBeLessThanOrEqual(0);
    expect(v.x).toBeGreaterThanOrEqual(1 - v.zoom - 1e-9);
    expect(v.y).toBeLessThanOrEqual(0);
  });

  it("fits a tall phone capture inside a wide frame", () => {
    const v = viewFor(null, 390 / 844, frame, 390, 700);
    expect(v.zoom).toBeLessThan(1);
    expect(v.x).toBeGreaterThan(0);
  });
});
