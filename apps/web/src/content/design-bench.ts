// The with/without benchmark shown on /design: a snapshot of tools/design/eval/runs/2026-12-04
// (README.md, results.json and judge.json there). The prompt-only builds are the 2026-12-03 run's,
// unchanged; the With Kesai builds were re-run that day with playbook v2 and the combined checker.
// Re-score with `bun run bench eval/runs/2026-12-04` in tools/design. The builds themselves are
// served from public/media/design/builds (`bun run publish-builds`); screenshots in
// public/media/design are their first 1440×900 viewport, the poster while a build loads.

export const BENCH_DATE = "4 Dec 2026";
/** The run's folder in the repository (`https://github.com/<repo>/<path>`). */
export const BENCH_PATH = "tree/main/tools/design/eval/runs/2026-12-04";
const RUN = "2026-12-04";

export type Arm = "baseline" | "kesai";

export const ARM_LABELS: Record<Arm, string> = {
  baseline: "Prompt only",
  kesai: "With Kesai",
};

export interface BenchBrief {
  id: "dashboard" | "settings" | "pricing";
  label: string;
  /** What was built, for captions. */
  subject: string;
  prompt: string;
  /** check fails and warns per arm (combined checker, all three viewports, light). */
  checks: Record<Arm, { fail: number; warn: number; fails: string[] }>;
  /** The blind judge's pick (screenshots, arms hidden behind A/B). */
  preferred: Arm;
}

export const BENCH: readonly BenchBrief[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    subject: "a support team's analytics dashboard",
    prompt:
      "Build the analytics dashboard for a customer-support team lead at a 40-person SaaS company: ticket volume, first-response time, backlog by priority and each agent's workload. Make it not look AI-generated.",
    checks: {
      baseline: {
        fail: 4,
        warn: 8,
        fails: ["accent-stripe", "type-scale", "min-text-size", "contrast"],
      },
      kesai: { fail: 0, warn: 3, fails: [] },
    },
    preferred: "baseline",
  },
  {
    id: "settings",
    label: "Settings",
    subject: "workspace settings for a project-management app",
    prompt:
      "Build the workspace settings page for a project-management app: general, members, notifications, integrations and a danger zone. Make it not look AI-generated.",
    checks: {
      baseline: { fail: 2, warn: 3, fails: ["contrast", "focus"] },
      kesai: { fail: 0, warn: 3, fails: [] },
    },
    preferred: "baseline",
  },
  {
    id: "pricing",
    label: "Pricing",
    subject: "pricing for an uptime-monitoring tool",
    prompt:
      "Build the pricing page for an uptime-monitoring developer tool with Free, Team and Business plans. Make it not look AI-generated.",
    checks: {
      baseline: {
        fail: 5,
        warn: 8,
        fails: ["type-scale", "contrast", "targets", "tabular-nums", "clipping"],
      },
      kesai: { fail: 0, warn: 1, fails: [] },
    },
    preferred: "baseline",
  },
];

/** The live build, as the agent wrote it (fonts inlined; see publish-builds). */
export const buildSrc = (brief: BenchBrief["id"], arm: Arm): string =>
  `/media/design/builds/${RUN}/${arm}/${brief}.html`;

/** A build's phone screenshot (390×844 at 2x), the poster on narrow screens. */
export const benchShotPhone = (brief: BenchBrief["id"], arm: Arm): string =>
  `/media/design/${brief}-${arm}-phone.webp`;

/** The first viewport of one build. */
export const benchShot = (brief: BenchBrief["id"], arm: Arm): string =>
  `/media/design/${brief}-${arm}.webp`;

/**
 * Crops keyed by the tell they show, each of something check_design flagged: from the prompt-only
 * benchmark builds, or from the calibration screens in tools/design/eval/screens (built to be
 * flagged, with invented companies), which the captions say.
 */
export const SPECIMENS: Record<
  string,
  { src: string; width: number; height: number; flagged: string }
> = {
  eyebrow: {
    src: "/media/design/tell-eyebrow-serif.webp",
    width: 1216,
    height: 316,
    flagged: "Prompt-only dashboard. Flagged: eyebrow, tasteful-default, gradient-text",
  },
  "accent-stripe": {
    src: "/media/design/tell-accent-stripe.webp",
    width: 1290,
    height: 262,
    flagged: "Prompt-only dashboard. Flagged: accent-stripe",
  },
  dots: {
    src: "/media/design/tell-dots.webp",
    width: 510,
    height: 161,
    flagged: "Prompt-only settings. Flagged: dots",
  },
  "fake-specificity": {
    src: "/media/design/tell-fake-specificity.webp",
    width: 1400,
    height: 201,
    flagged:
      "Calibration screen, built to be flagged. Flagged: fake-specificity, hype-copy, purple-gradient",
  },
  "icon-tiles": {
    src: "/media/design/tell-icon-tiles.webp",
    width: 1400,
    height: 230,
    flagged:
      "Calibration screen, built to be flagged. Flagged: icon-tiles, bare-delta, card-row, eyebrow",
  },
  glow: {
    src: "/media/design/tell-glow.webp",
    width: 1400,
    height: 566,
    flagged:
      "Calibration screen, built to be flagged. Flagged: glow, purple-gradient, gradient-text, hype-copy",
  },
  "hype-copy": {
    src: "/media/design/tell-em-dash.webp",
    width: 968,
    height: 94,
    flagged: "Prompt-only pricing. Flagged: hype-copy (38 em dashes per 1,000 words), dots",
  },
};

/**
 * Tells with a demo: one small UI fragment drawn as the AI default and as the fix
 * (tools/design/eval/tell-demos.html, rendered by `bun run demos` in tools/design).
 */
export const DEMOS = [
  "eyebrow",
  "subtitle-stack",
  "sentence-button",
  "hype-copy",
  "fake-specificity",
  "dots",
  "accent-stripe",
  "icon-tiles",
  "bare-delta",
  "nested-frames",
  "badge-rainbow",
  "glow",
  "type-noise",
  "tasteful-default",
] as const;

export const DEMO_SIZE = { width: 1200, height: 472 };

export const demoShot = (tell: string, side: "slop" | "fixed"): string =>
  `/media/design/demo-${tell}-${side}.webp`;

/**
 * /design checked by its own tool: tools/design's check CLI (the audit script + check_design's
 * scoring) against the local build, three widths × two themes. Re-run it when the page changes.
 */
export const DOGFOOD = {
  date: "4 Dec 2026",
  viewports: "1440, 768 and 390px wide",
  command: [
    "bun run check https://kesai.dev/design \\",
    "  --mode website --theme-key cc:theme \\",
    "  --themes light,dark \\",
    "  --viewports desktop,768x1024,phone",
  ].join("\n"),
  output: [
    "PASS: 0 fail, 3 warn, 42 pass",
    "! spacing-scale  14.3% of spacing off the 4px grid",
    "! type-scale     14/15/16px steps (the shared header and footer)",
    "! targets        62 targets under 44px on phone",
  ].join("\n"),
};

/**
 * One With Kesai build in several palettes: the v3.5 soft dashboard
 * (tools/design/eval/runs/2026-12-04-v8), recoloured by swapping only its colour tokens. The page
 * picks the palette and posts it into the sandboxed frame (see LiveBuild's `palette`).
 */
export const PALETTE_DEMO = {
  src: "/media/design/builds/palette/dashboard.html",
  poster: {
    desktop: "/media/design/palette-dashboard.webp",
    phone: "/media/design/palette-dashboard-phone.webp",
  },
  palettes: [
    { id: "tangerine", label: "Tangerine", swatch: "#e2540e" },
    { id: "ink", label: "Ink", swatch: "#17171a" },
    { id: "cobalt", label: "Kesai cobalt", swatch: "#3451e0" },
    { id: "berry", label: "Berry", swatch: "#b5235f" },
    { id: "periwinkle", label: "Periwinkle", swatch: "#4a5fd0" },
  ],
} as const;
