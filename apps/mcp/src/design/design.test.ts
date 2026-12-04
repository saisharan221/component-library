// check_design scoring and playbook content. Calibration fixtures are real Chromium audits of
// tools/design/eval/screens (re-record with `bun --filter @cc/design-tool calibrate`).
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CALIBRATION,
  CHECK_COUNT,
  PATTERN_GUIDES,
  PATTERNS,
  PLAYBOOK_VERSION,
  TELLS,
} from "@cc/core/design-playbook";
import { AUDIT_SCRIPT, AUDIT_VERSION } from "./audit.ts";
import {
  type Audit,
  CHECK_IDS,
  type CheckInput,
  checkDesign,
  consoleErrors,
  renderCheckResult,
} from "./checks.ts";
import { renderPlaybook, SECTIONS } from "./render.ts";

const FIX = join(import.meta.dir, "fixtures");
const calibration = JSON.parse(readFileSync(join(FIX, "calibration.json"), "utf8")) as Record<
  string,
  {
    pattern: CheckInput["pattern"];
    mode: CheckInput["mode"];
    mustFail?: string[];
    mustWarn?: string[];
    exceptions?: string[];
    specs?: CheckInput["specs"];
  }
>;
const audit = (name: string, vp: "desktop" | "phone") =>
  readFileSync(join(FIX, "audits", `${name}.${vp}.json`), "utf8");
const run = (name: string, extra: Partial<CheckInput> = {}) => {
  const c = calibration[name];
  if (!c) throw new Error(`no calibration case ${name}`);
  return checkDesign({
    audits: [audit(name, "desktop"), audit(name, "phone")],
    pattern: c.pattern,
    mode: c.mode,
    exceptions: c.exceptions,
    specs: c.specs,
    ...extra,
  });
};
const ids = (r: ReturnType<typeof checkDesign>, s: "fail" | "warn") =>
  r.findings.filter((f) => f.status === s).map((f) => f.id);

/** A clean desktop audit to mutate in unit tests. */
const base = (over: Audit = {}): string =>
  JSON.stringify({
    ...JSON.parse(audit("strong-table", "desktop")),
    ...over,
  });

describe("character (playbook v3)", () => {
  const strong = JSON.parse(audit("strong-table", "desktop")) as Audit;
  const top = strong.type?.largest?.[0];
  const find = (specs: CheckInput["specs"]) =>
    checkDesign({ audits: [base()], specs, verbose: true }).findings.find(
      (f) => f.id === "character",
    );

  test("without a decision it is reported missing, not failed", () => {
    const r = checkDesign({ audits: [base()] });
    expect(r.missing.join(" ")).toContain("Character:");
    expect(r.findings.find((f) => f.id === "character")).toBeUndefined();
  });

  test("a declared hero must be the largest type", () => {
    expect(top).toBeDefined();
    const hero = String(top?.[1] ?? "");
    expect(find({ character: { decision: "The total owed is the page", hero } })?.status).toBe(
      "pass",
    );
    expect(
      find({ character: { decision: "The total owed is the page", hero: "Not on this page" } })
        ?.status,
    ).toBe("warn");
  });

  test("a declared accent must be in real use", () => {
    expect(
      find({ character: { decision: "Overdue rows carry the one magenta", accent: "#d6249f" } })
        ?.status,
    ).toBe("warn");
    expect(
      find({ character: { decision: "A neutral page", accent: "#777777" } })?.measured,
    ).toContain("isn't a saturated colour");
  });

  test("a character-only spec keeps the reference's measured specs as the comparison", () => {
    const r = checkDesign({
      audits: [base()],
      specs: { character: { decision: "Overdue invoices sort first" } },
      resolvedRefs: [
        {
          id: "grafana/dashboard",
          name: "Grafana Dashboard",
          url: "https://kesai.dev/sites/grafana",
          specs: { typeSizes: [40, 41], radius: [30] },
        },
      ],
      references: ["grafana/dashboard"],
      verbose: true,
    });
    const type = r.findings.find((f) => f.id === "spec-type");
    expect(type?.measured).toContain("vs Grafana Dashboard");
    expect(type?.status).toBe("warn");
  });
});

describe("calibration: strong screens are not flagged", () => {
  for (const name of Object.keys(calibration).filter((n) => n.startsWith("strong"))) {
    test(name, () => {
      const r = run(name);
      expect(ids(r, "fail")).toEqual([]);
      // Only advisory phone tap-target warnings are tolerated on strong screens.
      expect(ids(r, "warn").filter((id) => id !== "targets")).toEqual([]);
    });
  }

  test("a legitimate KPI row passes only with a reasoned exception", () => {
    const without = run("strong-ops-kpi", { exceptions: [] });
    expect(ids(without, "warn")).toContain("card-row");
    const withReason = run("strong-ops-kpi");
    const f = withReason.findings.find((x) => x.id === "card-row");
    expect(f?.status).toBe("pass");
    expect(f?.exception).toContain("live counters");
    const lazy = run("strong-ops-kpi", { exceptions: ["card-row: fine"] });
    expect(ids(lazy, "warn")).toContain("card-row");
  });
});

describe("calibration: known slop is flagged", () => {
  for (const name of Object.keys(calibration).filter((n) => n.startsWith("slop"))) {
    test(name, () => {
      const r = run(name);
      const fails = ids(r, "fail");
      const flagged = [...fails, ...ids(r, "warn")];
      for (const id of calibration[name]?.mustFail ?? []) expect(fails).toContain(id);
      for (const id of calibration[name]?.mustWarn ?? []) expect(flagged).toContain(id);
      // Warn-only tells (no mustFail) only need their warnings; the rest must block.
      if (calibration[name]?.mustFail) {
        expect(r.verdict).toBe("fix");
        expect(r.summary.exitCode).toBe(1);
      }
    });
  }
});

describe("check_design rules", () => {
  test("parse errors and missing audits are reported, not thrown", () => {
    const r = checkDesign({ audits: ["not json", JSON.stringify({ v: "other/1" })] });
    expect(r.missing.join(" ")).toContain("audits[0]: not valid JSON");
    expect(r.missing.join(" ")).toContain("audits[1]: missing `v: kesai-audit/");
    expect(r.verdict).toBe("incomplete");
    expect(r.summary.fail).toBe(0);
  });

  test("coverage: viewports, theme, states, screens, references, decisions", () => {
    const r = checkDesign({
      audits: [base()],
      pattern: "table",
      dials: { theme: "both" },
      states: ["empty", "loading"],
      screens: ["/invoices", "/customers"],
    });
    const m = r.missing.join("\n");
    expect(m).toContain("Phone audit");
    expect(m).toContain("Tablet audit");
    expect(m).toContain("dark theme");
    expect(m).toContain("no-results, error, long, selected");
    expect(m).toContain("/invoices, /customers");
    expect(m).toContain("References");
    expect(m).toContain("Decisions");
    expect(r.verdict).toBe("incomplete");
  });

  test("a complete, clean submission passes", () => {
    const r = checkDesign({
      audits: [
        audit("strong-table", "desktop"),
        audit("strong-table", "phone"),
        base({ vp: { w: 820, h: 1180 } }),
      ],
      pattern: "table",
      states: PATTERN_GUIDES.table.states,
      references: ["Stripe invoices list"],
      decisions: ["a → b → c", "d → e → f", "g → h → i"],
      specs: {
        character: { decision: "Overdue invoices sort first with the amount at risk" },
        shape: { style: "middle", reason: "quiet next to dense figures" },
        composition: [
          { decision: "Remind sits on each overdue invoice's row", from: "stripe/invoices" },
          { decision: "The amount at risk leads, above the list it sums", from: "stripe/invoices" },
        ],
      },
      exceptions: ["targets: phone layout is read-only for this release"],
    });
    expect(r.missing).toEqual([]);
    expect(r.verdict).toBe("pass");
    expect(r.summary.exitCode).toBe(0);
  });

  test("primary action must be visible in the first viewport", () => {
    const hit = checkDesign({ audits: [base()], primaryAction: "New invoice" });
    expect(hit.findings.find((f) => f.id === "primary-action")).toBeUndefined();
    const miss = checkDesign({ audits: [base()], primaryAction: "Send reminders" });
    expect(miss.findings.find((f) => f.id === "primary-action")?.status).toBe("fail");
  });

  test("rendered values are compared with committed specs", () => {
    const r = checkDesign({
      audits: [base()],
      specs: { typeSizes: [12, 16, 24], radius: [4], fontFamilies: ["Inter"], accentCount: 0 },
      verbose: true,
    });
    const by = Object.fromEntries(r.findings.map((f) => [f.id, f]));
    expect(by["spec-type"]?.status).toBe("fail");
    expect(by["spec-type"]?.measured).toContain("off-spec sizes");
    expect(by["spec-radius"]?.status).not.toBe("pass");
    expect(by["spec-fonts"]?.status).toBe("warn");
    expect(by["accent-count"]?.status).toBe("warn");
  });

  test("mode changes thresholds: one eyebrow is fine on a website, not in an app", () => {
    const a = base({ text: { ...JSON.parse(base()).text, eyebrows: 1 } });
    expect(
      checkDesign({ audits: [a], mode: "website" }).findings.find((f) => f.id === "eyebrow"),
    ).toBeUndefined();
    expect(
      checkDesign({ audits: [a], mode: "platform" }).findings.find((f) => f.id === "eyebrow")
        ?.status,
    ).toBe("warn");
  });

  test("findings carry reference and component-swap pointers", () => {
    const r = run("slop-table", { references: ["Linear issues list"] });
    const nested = r.findings.find((f) => f.id === "nested-frames");
    expect(nested?.lookAt).toContain("Linear issues list");
    expect(nested?.swap).toBe('compare_components({ type: "data-table" })');
    expect(nested?.where?.length).toBeGreaterThan(0);
  });

  test("self-report path scores at lower confidence", () => {
    const r = checkDesign({
      selfReport: {
        nestedFrames: 1,
        accentStripes: 0,
        maxButtonWords: 7,
        gradients: "purple",
        accentColors: 1,
      },
    });
    expect(r.confidence).toBe("self-reported");
    expect(ids(r, "fail").sort()).toEqual(["button-label", "nested-frames", "purple-gradient"]);
    expect(r.missing.join(" ")).not.toContain("Phone audit");
  });

  test("task priority: summary cards pushing the work below the fold", () => {
    const a = JSON.parse(base());
    a.fold = { ...a.fold, summaryCardsH: 460, firstControlY: 980 };
    const r = checkDesign({ audits: [JSON.stringify(a)], mode: "platform" });
    expect(r.findings.find((f) => f.id === "summary-above-work")?.status).toBe("fail");
  });
});

describe("overlap, clipping, images, console (benchmark misses)", () => {
  const one = (
    name: string,
    vp: "desktop" | "phone",
    id: string,
    extra: Partial<CheckInput> = {},
  ) =>
    checkDesign({ audits: [audit(name, vp)], verbose: true, ...extra }).findings.find(
      (f) => f.id === id,
    );
  // biome-ignore lint/suspicious/noExplicitAny: tests poke arbitrary audit fields
  const mutate = (fn: (a: Record<string, any>) => void, vp: "desktop" | "phone" = "desktop") => {
    const a = JSON.parse(audit("strong-layered", vp));
    fn(a);
    return JSON.stringify(a);
  };

  test("benchmark miss 1: a plan card pulled past its joined neighbours fails overlap on desktop", () => {
    const r = run("slop-pricing");
    const f = r.findings.find((x) => x.id === "overlap");
    expect(f?.status).toBe("fail");
    expect(f?.measured).toContain("joined cards with offset edges");
    expect(f?.where).toEqual(["desktop 1440×900 light"]);
    expect(f?.evidence?.[0]).toMatch(
      /^desktop: .*section\.plan \[\d+,\d+ \d+×\d+\] joins .* offset 16px$/,
    );
    expect(f?.fix).toContain("gap");
  });

  test("benchmark miss 2: a comparison table cut at phone width with no scroll cue fails clipping", () => {
    const f = run("slop-pricing").findings.find((x) => x.id === "clipping");
    expect(f?.status).toBe("fail");
    expect(f?.where).toEqual(["phone 390×844 light"]);
    expect(f?.evidence?.[0]).toMatch(
      /^phone: .*div\.scroll .* hides \d+ of 560px .* no scroll cue/,
    );
    expect(f?.fix).toContain("Scroll for more");
    // Same page on desktop: the table fits, nothing to report.
    expect(one("slop-pricing", "desktop", "clipping")?.status).toBe("pass");
  });

  test("covered text, colliding cards, cut text and broken images are each named with evidence", () => {
    const r = run("slop-overlap");
    const by = Object.fromEntries(r.findings.map((f) => [f.id, f]));
    const ov = by.overlap?.evidence?.join("\n") ?? "";
    expect(ov).toContain('h1 "Release notes" covered by header.top');
    expect(ov).toContain("(fixed)");
    expect(ov).toContain("covered by main > div.grid > section.card > span.new");
    expect(ov).toMatch(/overlaps .* by \d+×24/);
    expect(by.clipping?.evidence?.join("\n")).toContain("overflow:hidden");
    expect(by.images?.status).toBe("fail");
    expect(by.images?.evidence?.[0]).toContain("missing-screenshot.png");
    const md = renderCheckResult(r);
    expect(md).toContain("  - desktop: main > h1");
  });

  test("intentional layering passes: open menu, avatar stack, badge on icon, sticky bar, cued scroller", () => {
    for (const vp of ["desktop", "phone"] as const) {
      expect(one("strong-layered", vp, "overlap")?.status).toBe("pass");
      expect(one("strong-layered", vp, "clipping")?.status).toBe("pass");
      expect(one("strong-layered", vp, "images")?.status).toBe("pass");
    }
    const phone = JSON.parse(audit("strong-layered", "phone"));
    expect(phone.clip.scrollCued).toBeGreaterThanOrEqual(1);
    expect(phone.overlap.sampled).toBeGreaterThan(20);
    // The fade/hint is what makes it pass: the same scroller without one fails.
    const bare = mutate((a) => {
      a.clip.scrollNoCue = 1;
      a.clip.scrollExamples = [
        "div.table-wrap [16,300 358×280] hides 400 of 760px (53%) with no scroll cue",
      ];
    }, "phone");
    expect(checkDesign({ audits: [bare] }).findings.find((f) => f.id === "clipping")?.status).toBe(
      "fail",
    );
  });

  test("each overlap kind alone fails, and the fix addresses that kind only", () => {
    const kinds = [
      ["text", "Covered text"],
      ["boxes", "Colliding blocks"],
      ["seams", "Offset joined cards"],
    ] as const;
    for (const [k, fixHead] of kinds) {
      const f = checkDesign({ audits: [mutate((a) => (a.overlap[k] = 1))] }).findings.find(
        (x) => x.id === "overlap",
      );
      expect(f?.status).toBe("fail");
      expect(f?.fix.startsWith(fixHead)).toBe(true);
    }
  });

  test("audits from the previous script version skip the new checks instead of passing them", () => {
    const old = mutate((a) => {
      a.v = "kesai-audit/1";
      delete a.overlap;
      delete a.clip;
      delete a.resources;
    });
    const r = checkDesign({ audits: [old], verbose: true });
    for (const id of ["overlap", "clipping", "console-errors"])
      expect(r.findings.find((f) => f.id === id)).toBeUndefined();
  });

  test("page overflow names the element that pushes it", () => {
    const f = checkDesign({
      audits: [
        mutate((a) => {
          a.layout.overflowX = true;
          a.layout.overflowXBy = 170;
          a.layout.overflowXExamples = [
            "table.compare [16,900 560×400] ends at x=576 (viewport 390)",
          ];
        }, "phone"),
      ],
    }).findings.find((x) => x.id === "overflow");
    expect(f?.measured).toContain("170px too wide");
    expect(f?.evidence?.[0]).toContain("ends at x=576");
  });

  test("stretched images fail, heavy crops warn", () => {
    const st = (d: number, c: number) =>
      checkDesign({
        audits: [mutate((a) => Object.assign(a.layout, { distorted: d, cropped: c }))],
      }).findings.find((x) => x.id === "images")?.status;
    expect(st(1, 0)).toBe("fail");
    expect(st(0, 1)).toBe("warn");
    expect(st(0, 0)).toBeUndefined();
  });

  test("console: real errors fail once, noise and warnings don't", () => {
    expect(
      consoleErrors([
        "Uncaught TypeError: Cannot read properties of undefined (reading 'map')",
        "Failed to load resource: the server responded with a status of 404 () (app.css)",
        "GET /favicon.ico 404",
        "DevTools failed to load source map: Could not load content for chrome-extension://abc",
        "[vite] connected.",
        { type: "warning", text: "TypeError-looking warning" },
        { type: "error", text: "Hydration failed" },
        { level: "log", message: "hello" },
      ]),
    ).toEqual([
      "Uncaught TypeError: Cannot read properties of undefined (reading 'map')",
      "Failed to load resource: the server responded with a status of 404 () (app.css)",
      "Hydration failed",
    ]);
    const r = checkDesign({
      audits: [audit("strong-layered", "desktop"), audit("strong-layered", "phone")],
      console: [{ type: "error", text: "ReferenceError: chart is not defined" }],
    });
    const f = r.findings.find((x) => x.id === "console-errors");
    expect(f?.status).toBe("fail");
    expect(f?.where).toEqual(["desktop 1440×900 light"]); // counted once, not per viewport
    expect(f?.evidence).toEqual(["desktop: ReferenceError: chart is not defined"]);
    const quiet = checkDesign({
      audits: [audit("strong-layered", "desktop")],
      console: ["[HMR] connected", { type: "warning", text: "slow network" }],
      verbose: true,
    });
    expect(quiet.findings.find((x) => x.id === "console-errors")?.status).toBe("pass");
  });

  test("failed requests from Resource Timing fail console-errors without a console log", () => {
    const f = checkDesign({
      audits: [mutate((a) => (a.resources = { failed: 1, examples: ["404 script js/app.js"] }))],
    }).findings.find((x) => x.id === "console-errors");
    expect(f?.status).toBe("fail");
    expect(f?.evidence).toEqual(["404 script js/app.js"]);
  });

  test("self-report can state overlaps and clipped text", () => {
    const r = checkDesign({ selfReport: { overlaps: 1, clippedText: 2 } });
    expect(ids(r, "fail").sort()).toEqual(["clipping", "overlap"]);
  });
});

describe("playbook content", () => {
  test("every tell maps to real checks and every pattern to real tells", () => {
    expect(TELLS.length).toBe(30);
    for (const t of TELLS) for (const c of t.checks) expect(CHECK_IDS).toContain(c);
    for (const p of PATTERNS)
      for (const id of PATTERN_GUIDES[p].avoid) expect(TELLS.map((t) => t.id)).toContain(id);
    expect(new Set(TELLS.map((t) => t.id)).size).toBe(TELLS.length);
    expect(new Set(CHECK_IDS).size).toBe(CHECK_IDS.length);
    // kesai.dev/design states this number.
    expect(CHECK_IDS.length).toBe(CHECK_COUNT);
  });

  test("calibration includes good screens that must not change", () => {
    expect(CALIBRATION.some((c) => c.id === "good-screen" && /Keep it/.test(c.expect))).toBe(true);
  });

  test("a user's direction decides the style, cohesively", () => {
    const text = renderPlaybook({
      pattern: "dashboard",
      auditUrl: "https://mcp.test/design/audit.js",
      direction: "soft, very rounded,\n calm",
    });
    expect(text).toContain("## Direction (from the user)");
    expect(text).toContain('"soft, very rounded, calm"');
    expect(text).toContain("shape, type, density and colour");
    const none = renderPlaybook({
      pattern: "dashboard",
      auditUrl: "https://mcp.test/design/audit.js",
    });
    expect(none).not.toContain("## Direction");
  });

  test("default view stays compact and points at find_references with a fallback", () => {
    for (const p of PATTERNS) {
      const text = renderPlaybook({ pattern: p, auditUrl: "https://mcp.test/design/audit.js" });
      // ~4K tokens: v3 added Character, v3.2 Shape, v3.4 Composition; keep new text in sections, not the default view.
      expect(text.length).toBeLessThan(16_000);
      expect(text).toContain(`find_references({ pattern: "${PATTERN_GUIDES[p].refs.pattern ?? p}"`);
      expect(text).toContain("get_site");
      expect(text).toContain("https://mcp.test/design/audit.js");
      expect(text).toContain(PLAYBOOK_VERSION);
    }
    for (const section of SECTIONS)
      expect(renderPlaybook({ section, auditUrl: "x" }).length).toBeGreaterThan(500);
  });

  test("content is generalised: no private product names or people", () => {
    const all = [
      renderPlaybook({ section: "full", auditUrl: "x" }),
      renderPlaybook({ section: "calibration", auditUrl: "x" }),
      readdirSync(join(import.meta.dir, "../../../../tools/design/eval/screens")).join(" "),
    ].join("\n");
    for (const word of ["Videntic", "Sira", "Keenan", "AI Visibility", "inbox.md", "x-img"]) {
      expect(all).not.toContain(word);
    }
  });

  test("audit script is plain browser JS with a stable version", () => {
    expect(() => new Function(`return ${AUDIT_SCRIPT}`)).not.toThrow();
    expect(AUDIT_SCRIPT).toContain(`"${AUDIT_VERSION}"`);
    expect(AUDIT_SCRIPT).not.toContain("__name");
    // Served from auditUrl; the inline copy is only a fallback. Overlap/clipping sampling grew it.
    // v3.4 added chart spill and entity marks, v3.5 label collisions, explainers, same marks.
    expect(AUDIT_SCRIPT.length).toBeLessThan(65_000);
  });
});
