import { describe, expect, it } from "bun:test";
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
