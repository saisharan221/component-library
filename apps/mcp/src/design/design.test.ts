// check_design scoring and playbook content. Calibration fixtures are real Chromium audits of
// tools/design/eval/screens (re-record with `bun --filter @cc/design-tool calibrate`).
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { AUDIT_SCRIPT, AUDIT_VERSION } from "./audit.ts";
import { type Audit, CHECK_IDS, type CheckInput, checkDesign } from "./checks.ts";
import { CALIBRATION, PATTERN_GUIDES, PATTERNS, PLAYBOOK_VERSION, TELLS } from "./content.ts";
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
      expect(r.verdict).toBe("fix");
      expect(r.summary.exitCode).toBe(1);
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

describe("playbook content", () => {
  test("every tell maps to real checks and every pattern to real tells", () => {
    expect(TELLS.length).toBe(30);
    for (const t of TELLS) for (const c of t.checks) expect(CHECK_IDS).toContain(c);
    for (const p of PATTERNS)
      for (const id of PATTERN_GUIDES[p].avoid) expect(TELLS.map((t) => t.id)).toContain(id);
    expect(new Set(TELLS.map((t) => t.id)).size).toBe(TELLS.length);
    expect(new Set(CHECK_IDS).size).toBe(CHECK_IDS.length);
  });

  test("calibration includes good screens that must not change", () => {
    expect(CALIBRATION.some((c) => c.id === "good-screen" && /Keep it/.test(c.expect))).toBe(true);
  });

  test("default view stays compact and points at find_references with a fallback", () => {
    for (const p of PATTERNS) {
      const text = renderPlaybook({ pattern: p, auditUrl: "https://mcp.test/design/audit.js" });
      expect(text.length).toBeLessThan(13_000);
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
    expect(AUDIT_SCRIPT.length).toBeLessThan(40_000);
  });
});
