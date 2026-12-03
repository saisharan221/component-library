import { describe, expect, test } from "bun:test";
import { libraries } from "@cc/db";
import { chunk, parseArgs } from "./cli.ts";
import { iconCandidates, isSvgWithText, logoKey } from "./icons.ts";
import {
  classifyLicenceText,
  licenceClassOf,
  licenceFromSpdx,
  resolveAllowlist,
} from "./licence.ts";
import { backoffDelay, isRetryableStatus, limiter } from "./net.ts";
import { classifyRole, classifyType, TYPE_LABELS } from "./taxonomy.ts";
import { excludedSet } from "./upsert.ts";

describe("chunk", () => {
  test("splits into batches", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 10)).toEqual([]);
    expect(chunk([1, 2], 5)).toEqual([[1, 2]]);
  });
  test("rejects invalid sizes", () => {
    expect(() => chunk([1], 0)).toThrow();
    expect(() => chunk([1], 1.5)).toThrow();
  });
});

describe("parseArgs", () => {
  test("parses flags in both forms and ignores --", () => {
    const a = parseArgs([
      "--",
      "--dry-run",
      "--only=Shadcn-UI, magicui",
      "--out",
      "tmp",
      "--force",
    ]);
    expect(a.dryRun).toBe(true);
    expect(a.force).toBe(true);
    expect([...(a.only ?? [])]).toEqual(["shadcn-ui", "magicui"]);
    expect(a.out).toBe("tmp");
  });
  test("defaults and errors", () => {
    expect(parseArgs([])).toEqual({ dryRun: false, only: undefined, out: undefined, force: false });
    expect(() => parseArgs(["--nope"])).toThrow("Unknown argument");
    expect(() => parseArgs(["--out"])).toThrow("needs a value");
  });
});

describe("excludedSet", () => {
  test("maps keys to excluded.<db column> and bumps updated_at", () => {
    const set = excludedSet(libraries, ["licenceClass", "rankingScore"]);
    expect(Object.keys(set).sort()).toEqual(["licenceClass", "rankingScore", "updatedAt"]);
    const chunks = (set.licenceClass as unknown as { queryChunks: Array<{ value: string[] }> })
      .queryChunks;
    expect(chunks[0]?.value.join("")).toBe('excluded."licence_class"');
  });
});

describe("licence", () => {
  const MIT = `MIT License\n\nCopyright (c) 2024 X\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.`;
  test("classifyLicenceText", () => {
    expect(classifyLicenceText(MIT)).toBe("MIT");
    expect(
      classifyLicenceText(
        `${MIT}\n"Commons Clause" License Condition ... as part of an application`,
      ),
    ).toBe("MIT + Commons Clause");
    expect(classifyLicenceText("Commons Clause: you may not sell")).toBe("Commons Clause (other)");
    expect(
      classifyLicenceText(MIT.replace("subject to", "except you may not resell, subject to")),
    ).toBe("other");
    expect(classifyLicenceText("All rights reserved.")).toBe("other");
  });
  test("spdx + class + allowlist", () => {
    expect(licenceFromSpdx(null)).toBe("unknown");
    expect(licenceFromSpdx("NOASSERTION")).toBe("other");
    expect(licenceFromSpdx("Apache-2.0")).toBe("Apache-2.0");
    expect(licenceClassOf("MIT", false)).toBe("osi");
    expect(licenceClassOf("Custom", true)).toBe("allowlisted");
    expect(licenceClassOf("unknown", false)).toBe("not-stated");
    expect(licenceClassOf("Custom", false)).toBe("other");
    expect(resolveAllowlist("x", "MIT + Commons Clause", {})?.licence).toBe("MIT + Commons Clause");
    expect(
      resolveAllowlist("x", "Custom", { x: { licence: "Custom", reason: "ok" } })?.reason,
    ).toBe("ok");
    expect(resolveAllowlist("x", "Custom", {})).toBeUndefined();
  });
});

describe("taxonomy", () => {
  test("classifyType prefers the name, then name + title", () => {
    expect(classifyType({ name: "date-range-picker" })).toBe("date-range-picker");
    expect(classifyType({ name: "date-picker-demo" })).toBe("date-picker");
    expect(classifyType({ name: "cmdk" })).toBe("command-menu");
    expect(classifyType({ name: "magic-thing", title: "Animated modal" })).toBe("dialog");
    expect(classifyType({ name: "xyz" })).toBe("other");
  });
  test("classifyRole", () => {
    expect(classifyRole({ name: "x", type: "registry:example" })).toBe("demo");
    expect(classifyRole({ name: "button-demo-2" })).toBe("demo");
    expect(classifyRole({ name: "theme" })).toBe("style");
    expect(classifyRole({ name: "hero", type: "registry:block" })).toBe("block");
    expect(classifyRole({ name: "button", type: "registry:ui" })).toBe("ui");
    expect(classifyRole({ name: "util", type: "registry:lib" })).toBe("other");
  });
  test("labels", () => {
    expect(TYPE_LABELS["otp-input"]).toBe("OTP input");
    expect(TYPE_LABELS["dropdown-menu"]).toBe("Dropdown menu");
    expect(TYPE_LABELS["date-range-picker"]).toBe("Date range picker");
    expect(TYPE_LABELS.other).toBe("Other");
  });
});

describe("net helpers", () => {
  test("isRetryableStatus", () => {
    expect([429, 500, 503].every(isRetryableStatus)).toBe(true);
    expect([200, 301, 404].some(isRetryableStatus)).toBe(false);
  });
  test("backoffDelay grows exponentially, honours Retry-After, and caps", () => {
    expect(backoffDelay(0, "2")).toBe(2000);
    expect(backoffDelay(0, "9999")).toBe(60_000);
    const d0 = backoffDelay(0, null, 100);
    const d3 = backoffDelay(3, null, 100);
    expect(d0).toBeGreaterThanOrEqual(100);
    expect(d0).toBeLessThan(350);
    expect(d3).toBeGreaterThanOrEqual(800);
    expect(backoffDelay(30, null, 1000)).toBeLessThan(30_250);
  });
  test("limiter bounds concurrency and preserves results", async () => {
    const limit = limiter(2);
    let active = 0;
    let peak = 0;
    const results = await Promise.all(
      [1, 2, 3, 4, 5].map((n) =>
        limit(async () => {
          active++;
          peak = Math.max(peak, active);
          await new Promise((r) => setTimeout(r, 5));
          active--;
          return n * 2;
        }),
      ),
    );
    expect(results).toEqual([2, 4, 6, 8, 10]);
    expect(peak).toBe(2);
  });
  test("limiter propagates rejections without stalling the queue", async () => {
    const limit = limiter(1);
    const failed = limit(async () => {
      throw new Error("boom");
    });
    const ok = limit(async () => "ok");
    await expect(failed).rejects.toThrow("boom");
    expect(await ok).toBe("ok");
  });
});

describe("icons", () => {
  test("iconCandidates orders apple-touch-icon, icon by size, then favicon", () => {
    const html = `
      <link rel="icon" href="/favicon-16.png" sizes="16x16">
      <link rel="icon" href="/favicon-32.png" sizes="32x32">
      <link rel="apple-touch-icon" href="https://cdn.x.dev/apple.png" sizes="180x180">
      <link rel="stylesheet" href="/style.css">`;
    expect(iconCandidates(html, "https://x.dev/docs/")).toEqual([
      "https://cdn.x.dev/apple.png",
      "https://x.dev/favicon-32.png",
      "https://x.dev/favicon-16.png",
      "https://x.dev/favicon.ico",
    ]);
  });
  test("isSvgWithText and logoKey", () => {
    const enc = (s: string) => new TextEncoder().encode(s);
    expect(isSvgWithText(enc("<svg><text>🙂</text></svg>"))).toBe(true);
    expect(isSvgWithText(enc("<svg><path d='M0'/></svg>"))).toBe(false);
    expect(logoKey("magicui")).toBe("logos/128/magicui.png");
  });
});
