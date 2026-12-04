// Markdown views of the playbook. The default ("start") view is what an agent needs before
// building one screen, kept around ~1.5k tokens; everything else is one `section` away.

import {
  CALIBRATION,
  CONTEXT_RULES,
  DIALS,
  MODE_GUIDE,
  type Mode,
  PATTERN_GUIDES,
  PATTERNS,
  type Pattern,
  PLAYBOOK_VERSION,
  PRINCIPLES,
  SELF_CHECK,
  TELLS,
  type Tell,
  WORKFLOW,
} from "@cc/core/design-playbook";
import { AUDIT_SCRIPT } from "./audit.ts";
import { checkCatalogue } from "./checks.ts";

export const SECTIONS = [
  "start",
  "tells",
  "patterns",
  "checks",
  "audit",
  "calibration",
  "full",
] as const;
export type Section = (typeof SECTIONS)[number];

export interface PlaybookArgs {
  pattern?: Pattern;
  mode?: Mode;
  section?: Section;
  auditUrl: string;
  /** The user's style direction ("soft, very rounded, calm"), when they gave one. */
  direction?: string;
}

const tellLine = (t: Tell) =>
  `- **${t.name}** (\`${t.id}\`, ${t.scope}) — ${t.looks} Instead: ${t.instead}${t.unless ? ` OK when: ${t.unless}` : ""}`;

const tellFull = (t: Tell) =>
  [
    `### ${t.name} (\`${t.id}\`, ${t.scope})`,
    `- Looks like: ${t.looks}`,
    `- Why it reads as generated: ${t.why}`,
    `- Instead: ${t.instead}`,
    t.unless ? `- OK when: ${t.unless}` : null,
    `- Measured by: ${t.checks.length ? t.checks.map((c) => `\`${c}\``).join(", ") : "screenshot review"}`,
  ]
    .filter(Boolean)
    .join("\n");

function workflow(): string {
  return WORKFLOW.map(
    (s, i) => `${i + 1}. **${s.title}** — ${s.do.join(" ")} _Output: ${s.output}_`,
  ).join("\n");
}

function dials(): string {
  return DIALS.map(
    (d) => `- **${d.id}**: ${d.values.map((v) => `\`${v}\` ${d.guide[v]}`).join(" · ")}`,
  ).join("\n");
}

function patternSection(p: Pattern): string {
  const g = PATTERN_GUIDES[p];
  const avoid = g.avoid
    .map((id) => TELLS.find((t) => t.id === id))
    .filter((t): t is Tell => !!t)
    .map((t) => `\`${t.id}\` ${t.name.toLowerCase()}`)
    .join(", ");
  return [
    `## Pattern: ${p}`,
    `Job: ${g.job}`,
    `Keep: ${g.keep} Your Character decision works inside this structure, never replaces it.`,
    ...g.structure.map((s) => `- ${s}`),
    `Watch for: ${avoid}.`,
    `States to render: ${g.states.join(", ")}.`,
    `References: \`find_references({ pattern: "${g.refs.pattern ?? p}", mode: "${g.refs.mode}"${g.refs.density ? `, density: "${g.refs.density}"` : ""} })\`. Components to compare: ${g.components.map((c) => `\`${c}\``).join(", ")}.`,
  ].join("\n");
}

function modeSection(m: Mode): string {
  return [`## Mode: ${m}`, ...MODE_GUIDE[m].map((s) => `- ${s}`)].join("\n");
}

function auditSection(url: string, inline: boolean): string {
  const lines = [
    "## Audit script",
    `Load it from ${url} (plain JS, no dependencies) so it never enters your context:`,
    "```js",
    `const script = await (await fetch("${url}")).text();`,
    "const consoleErrors = []; // listen before page.goto",
    "page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));",
    "page.on('pageerror', (e) => consoleErrors.push(String(e)));",
    "for (const [w, h] of [[1440, 900], [820, 1180], [390, 844]]) for (const scheme of ['light', 'dark']) {",
    "  await page.setViewportSize({ width: w, height: h }); await page.emulateMedia({ colorScheme: scheme });",
    "  audits.push(await page.evaluate(script)); // a JSON string; pass it unchanged",
    "}",
    "```",
    "Then `check_design({ audits, console: consoleErrors.slice(0, 10), pattern, mode, dials, specs, references, states, decisions })`. Chrome DevTools MCP or a console work too: evaluate the script as an expression, and copy the console's errors.",
  ];
  if (inline) lines.push("", "Inline copy:", "```js", AUDIT_SCRIPT, "```");
  return lines.join("\n");
}

function checksSection(): string {
  return [
    "## check_design checks",
    ...checkCatalogue().map((c) => `- \`${c.id}\` ${c.title}: ${c.measures}`),
  ].join("\n");
}

export function renderPlaybook(args: PlaybookArgs): string {
  const section = args.section ?? "start";
  const mode = args.mode ?? (args.pattern ? PATTERN_GUIDES[args.pattern].refs.mode : undefined);
  const head = `# Kesai design playbook ${PLAYBOOK_VERSION}`;

  if (section === "tells")
    return [
      head,
      "## Tells (patterns that read as generated)",
      "A pattern is slop when it appears by reflex, regardless of the product. Universal tells are wrong almost everywhere; context tells depend on the screen.",
      ...TELLS.map(tellFull),
      "## Context rules",
      ...CONTEXT_RULES.map((r) => `- ${r}`),
    ].join("\n\n");
  if (section === "patterns") return [head, ...PATTERNS.map(patternSection)].join("\n\n");
  if (section === "checks") return [head, checksSection()].join("\n\n");
  if (section === "audit") return [head, auditSection(args.auditUrl, true)].join("\n\n");
  if (section === "calibration")
    return [
      head,
      "## Calibration cases (judge, including what NOT to change)",
      ...CALIBRATION.map((c) => `- **${c.id}**: ${c.case}\n  Expected: ${c.expect}`),
    ].join("\n");

  const full = section === "full";
  const direction = args.direction?.replace(/\s+/g, " ").trim().slice(0, 120);
  const relevant = args.pattern
    ? PATTERN_GUIDES[args.pattern].avoid
        .map((id) => TELLS.find((t) => t.id === id))
        .filter((t): t is Tell => !!t)
    : TELLS.filter((t) => t.scope === "universal");
  const block = (title: string, lines: string[]) => [`## ${title}`, ...lines].join("\n");
  return [
    head,
    "Follow every step in order; don't skip references, states or the check. Steps 1–3 come before any UI code.",
    direction ? directionBlock(direction) : null,
    block(
      "Principles",
      PRINCIPLES.map((p) => `- ${p}`),
    ),
    block("Workflow", [workflow()]),
    block("Dials (set from the brief; never leave on default)", [dials()]),
    mode ? modeSection(mode) : modesBoth(),
    args.pattern
      ? patternSection(args.pattern)
      : `## Patterns\nCall again with \`pattern\` for one of: ${PATTERNS.join(", ")}.`,
    full
      ? block("Tells", [
          ...TELLS.map(tellLine),
          "",
          "Context rules:",
          ...CONTEXT_RULES.map((r) => `- ${r}`),
        ])
      : block(args.pattern ? `Tells to avoid on a ${args.pattern}` : "Universal tells", [
          ...relevant.map(tellShort),
          `Full catalogue (${TELLS.length} tells with why/instead, context rules): \`section: "tells"\`.`,
        ]),
    block(
      "Self-check before you report",
      SELF_CHECK.map((q) => `- ${q}`),
    ),
    auditSection(args.auditUrl, false),
    full
      ? checksSection()
      : 'What each check measures: `section: "checks"`. Judgment cases: `section: "calibration"`.',
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** The user's direction decides the style; references and the rules still apply. */
const directionBlock = (d: string) =>
  [
    "## Direction (from the user)",
    `"${d}". Commit to it cohesively across shape, type, density and colour: it sets the dials and \`specs.shape\` (with \`from\`: the direction). References still supply mechanisms, and every anti-slop rule still applies.`,
  ].join("\n");

const tellShort = (t: Tell) =>
  `- \`${t.id}\` ${t.name}: ${t.instead}${t.unless ? ` (OK when: ${t.unless})` : ""}`;

function modesBoth(): string {
  return [
    "## Modes",
    `- **platform**: ${MODE_GUIDE.platform[0]}`,
    `- **website**: ${MODE_GUIDE.website[0]}`,
  ].join("\n");
}
