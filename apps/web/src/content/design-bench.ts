// The with/without benchmark shown on /design: a snapshot of tools/design/eval/runs/2026-12-03
// (README.md and results.json there). Re-score with `bun run bench eval/runs/2026-12-03` in
// tools/design; screenshots in public/media/design are the first 1440×900 viewport of each build.

export const BENCH_DATE = "3 Dec 2026";
/** The run's folder in the repository (`https://github.com/<repo>/<path>`). */
export const BENCH_PATH = "tree/main/tools/design/eval/runs/2026-12-03";

export type Arm = "baseline" | "playbook" | "playbook-refs";

export const ARM_LABELS: Record<Arm, string> = {
  baseline: "Prompt only",
  playbook: "Playbook",
  "playbook-refs": "Playbook and references",
};

export interface BenchBrief {
  id: "dashboard" | "settings" | "pricing";
  label: string;
  /** What was built, for captions. */
  subject: string;
  prompt: string;
  /** check fails and warns per arm (all three viewports, light). */
  checks: Record<Arm, { fail: number; warn: number }>;
  /** Blind 3-way ranking by one judge, 1 = best. */
  rank: Record<Arm, number>;
  /** The arm the judge ranked first: the "after" image. */
  best: Exclude<Arm, "baseline">;
}

export const BENCH: readonly BenchBrief[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    subject: "a support team's analytics dashboard",
    prompt:
      "Build the analytics dashboard for a customer-support team lead at a 40-person SaaS company: ticket volume, first-response time, backlog by priority and each agent's workload. Make it not look AI-generated.",
    checks: {
      baseline: { fail: 4, warn: 8 },
      playbook: { fail: 1, warn: 2 },
      "playbook-refs": { fail: 0, warn: 4 },
    },
    rank: { baseline: 3, playbook: 2, "playbook-refs": 1 },
    best: "playbook-refs",
  },
  {
    id: "settings",
    label: "Settings",
    subject: "workspace settings for a project-management app",
    prompt:
      "Build the workspace settings page for a project-management app: general, members, notifications, integrations and a danger zone. Make it not look AI-generated.",
    checks: {
      baseline: { fail: 2, warn: 3 },
      playbook: { fail: 0, warn: 2 },
      "playbook-refs": { fail: 0, warn: 1 },
    },
    rank: { baseline: 3, playbook: 1, "playbook-refs": 2 },
    best: "playbook",
  },
  {
    id: "pricing",
    label: "Pricing",
    subject: "pricing for an uptime-monitoring tool",
    prompt:
      "Build the pricing page for an uptime-monitoring developer tool with Free, Team and Business plans. Make it not look AI-generated.",
    checks: {
      baseline: { fail: 4, warn: 7 },
      playbook: { fail: 0, warn: 1 },
      "playbook-refs": { fail: 0, warn: 2 },
    },
    rank: { baseline: 3, playbook: 1, "playbook-refs": 2 },
    best: "playbook",
  },
];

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
    "! spacing-scale  14.1% of spacing off the 4px grid",
    "! type-scale     14/15/16px steps (the shared header and footer)",
    "! targets        59 targets under 44px on phone",
  ].join("\n"),
};
