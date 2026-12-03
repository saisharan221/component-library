// Design workflow on MCP: get_design_playbook, check_design, the design_ui prompt and two
// resources. Registered from server.ts with one call so it stays independent of other tool
// modules. Pure and stateless: no catalog or network access.

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { AUDIT_PATH, AUDIT_SCRIPT, AUDIT_VERSION } from "./audit.ts";
import { type CheckInput, checkDesign, renderCheckResult } from "./checks.ts";
import { MODES, PATTERN_GUIDES, PATTERNS, PLAYBOOK_VERSION } from "./content.ts";
import { renderPlaybook, SECTIONS } from "./render.ts";

export const DESIGN_TOOL_NAMES = ["get_design_playbook", "check_design"] as const;
export const DESIGN_PROMPT_NAMES = ["design_ui"] as const;
export const DESIGN_RESOURCE_URIS = ["kesai://design/playbook", "kesai://design/audit.js"] as const;

export const DEFAULT_AUDIT_URL = `https://mcp.kesai.dev${AUDIT_PATH}`;

/** Connect-time instruction line for server.ts INSTRUCTIONS. */
export const DESIGN_INSTRUCTIONS =
  "Before building or changing any UI (screen, page, component layout), call get_design_playbook with the pattern and follow its steps: references first, committed specs, real components, all states, then check_design on the rendered page until it passes.";

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true } as const;

const patternSchema = z.enum(PATTERNS).describe("Screen pattern.");
const modeSchema = z
  .enum(MODES)
  .describe(
    "`platform` = in-product UI people work in; `website` = pages that explain and convince.",
  );

const dialsSchema = z
  .object({
    density: z.enum(["dense", "balanced", "airy"]).optional(),
    expression: z.enum(["quiet", "balanced", "expressive"]).optional(),
    theme: z.enum(["light", "dark", "both"]).optional(),
    shape: z.enum(["sharp", "soft", "round"]).optional(),
  })
  .describe("Style dials you set from the brief.");

const specsSchema = z
  .object({
    typeSizes: z.array(z.number().positive().max(200)).max(8).optional(),
    spacing: z.array(z.number().nonnegative().max(400)).max(8).optional(),
    radius: z.array(z.number().nonnegative().max(100)).max(4).optional(),
    accentCount: z.number().int().min(0).max(6).optional(),
    fontFamilies: z.array(z.string().min(1).max(60)).max(3).optional(),
    density: z.enum(["dense", "balanced", "airy"]).optional(),
  })
  .describe(
    "Your committed specs (px), usually derived from find_references specs. Rendered values are compared against them.",
  );

const selfReportSchema = z
  .object({
    viewport: z.enum(["desktop", "tablet", "phone"]).optional(),
    theme: z.enum(["light", "dark"]).optional(),
    distinctFontSizes: z.number().int().min(0).max(40).optional(),
    smallestTextPx: z.number().positive().max(100).optional(),
    accentColors: z.number().int().min(0).max(20).optional(),
    nestedFrames: z.number().int().min(0).max(100).optional(),
    dotSeparators: z.number().int().min(0).max(500).optional(),
    accentStripes: z.number().int().min(0).max(100).optional(),
    iconTiles: z.number().int().min(0).max(100).optional(),
    sameSizeCardRows: z.number().int().min(0).max(20).optional(),
    eyebrows: z.number().int().min(0).max(100).optional(),
    gradients: z.enum(["none", "subtle", "purple", "text"]).optional(),
    glows: z.number().int().min(0).max(100).optional(),
    maxButtonWords: z.number().int().min(0).max(40).optional(),
    numericTabular: z.boolean().optional(),
    primaryActionVisible: z.boolean().optional(),
    contrastFails: z.number().int().min(0).max(1000).optional(),
  })
  .describe(
    "Only when no browser can run the audit: what you counted from screenshots/code. Scored at lower confidence.",
  );

function result(text: string, data: Record<string, unknown>): CallToolResult {
  return {
    content: [
      { type: "text", text },
      { type: "text", text: JSON.stringify(data) },
    ],
    structuredContent: data,
  };
}

export function registerDesignTools(server: McpServer, deps: { auditUrl?: string } = {}): void {
  const auditUrl = deps.auditUrl ?? DEFAULT_AUDIT_URL;

  server.registerTool(
    "get_design_playbook",
    {
      title: "Get design playbook",
      description:
        "Kesai's anti-slop UI workflow. Call before building or changing UI. Default returns the step workflow (brief → find_references → committed specs → real components → states → screenshots → check_design), style dials, the pattern's guidance and the tells to avoid. `section` returns more: tells (30-pattern catalogue), patterns, checks, audit (inline audit script), calibration, full.",
      inputSchema: {
        pattern: patternSchema.optional(),
        mode: modeSchema.optional(),
        section: z.enum(SECTIONS).default("start").describe("Which part to return."),
      },
      annotations: { title: "Get design playbook", ...READ_ONLY, openWorldHint: false },
    },
    async (args) => {
      const text = renderPlaybook({
        pattern: args.pattern,
        mode: args.mode,
        section: args.section,
        auditUrl,
      });
      return {
        content: [{ type: "text", text }],
        structuredContent: {
          version: PLAYBOOK_VERSION,
          section: args.section,
          pattern: args.pattern ?? null,
          mode: args.mode ?? (args.pattern ? PATTERN_GUIDES[args.pattern].refs.mode : null),
          auditUrl,
          auditVersion: AUDIT_VERSION,
        },
      };
    },
  );

  server.registerTool(
    "check_design",
    {
      title: "Check rendered design",
      description:
        "Scores a rendered UI for AI-slop tells, task priority, accessibility basics and drift from your committed specs. Run the playbook's audit script in your browser on each viewport × theme and pass the returned JSON strings in `audits` (or `selfReport` without a browser). Returns verdict fix | incomplete | pass, findings with measured values, fixes, references to look at and component swaps, plus what is still unverified. Input is capped at 64 JSON values in total: send what you have.",
      inputSchema: {
        audits: z
          .array(z.string().min(2).max(40_000))
          .max(6)
          .optional()
          .describe(
            "Audit script results, unchanged, one per viewport × theme (desktop, tablet, phone; light/dark).",
          ),
        selfReport: selfReportSchema.optional(),
        pattern: patternSchema.optional(),
        mode: modeSchema.optional(),
        dials: dialsSchema.optional(),
        specs: specsSchema.optional(),
        primaryAction: z
          .string()
          .min(1)
          .max(60)
          .optional()
          .describe("Label of the screen's main action from your brief, e.g. `New invoice`."),
        references: z
          .array(z.string().min(1).max(120))
          .max(4)
          .optional()
          .describe("References you used (site + screen)."),
        states: z
          .array(z.string().min(1).max(40))
          .max(8)
          .optional()
          .describe("States you rendered and checked, e.g. empty, loading, error, long."),
        screens: z
          .array(z.string().min(1).max(200))
          .max(6)
          .optional()
          .describe("URLs/paths of every screen you changed; each needs an audit."),
        decisions: z
          .array(z.string().min(1).max(300))
          .max(3)
          .optional()
          .describe("Your 3 most visible decisions: 'decision → mechanism → what the user gets'."),
        exceptions: z
          .array(z.string().min(1).max(300))
          .max(6)
          .optional()
          .describe("Deliberate keeps as `check-id: reason` (reason ≥3 words)."),
        verbose: z.boolean().default(false).describe("Include passing checks."),
      },
      annotations: { title: "Check rendered design", ...READ_ONLY, openWorldHint: false },
    },
    async (args) => {
      const out = checkDesign(args as CheckInput);
      return result(renderCheckResult(out), out as unknown as Record<string, unknown>);
    },
  );

  server.registerResource(
    "design-playbook",
    "kesai://design/playbook",
    {
      title: "Design playbook (full)",
      description:
        "The whole Kesai design playbook: workflow, dials, tells, context rules, patterns and checks.",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: renderPlaybook({ section: "full", auditUrl }),
        },
      ],
    }),
  );

  server.registerResource(
    "design-audit",
    "kesai://design/audit.js",
    {
      title: "Design audit script",
      description:
        "Dependency-free DOM audit to run on a rendered page; returns the JSON check_design scores.",
      mimeType: "text/javascript",
    },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: "text/javascript", text: AUDIT_SCRIPT }],
    }),
  );

  server.registerPrompt(
    "design_ui",
    {
      title: "Design UI without slop",
      description:
        "Kick off Kesai's design workflow for a screen: brief, references, specs, build, states, check.",
      argsSchema: {
        brief: z
          .string()
          .min(1)
          .max(1000)
          .describe("What to build, e.g. `analytics dashboard for a support team`."),
        pattern: z
          .string()
          .max(20)
          .optional()
          .describe(`One of: ${PATTERNS.join(", ")}.`),
        mode: z.string().max(10).optional().describe("`platform` or `website`."),
      },
    },
    (args) => {
      const pattern = (PATTERNS as readonly string[]).includes(args.pattern ?? "")
        ? args.pattern
        : undefined;
      const mode = args.mode === "website" || args.mode === "platform" ? args.mode : undefined;
      const call = JSON.stringify({ ...(pattern ? { pattern } : {}), ...(mode ? { mode } : {}) });
      const text = [
        `Build this UI so it doesn't look generated: ${args.brief}`,
        "",
        `1. Call \`get_design_playbook(${call === "{}" ? "" : call})\`${pattern ? "" : " with the closest pattern"} and follow its steps in order.`,
        "2. Write the brief (who, the one job, frequency, mode, what only this product does) and set the dials with a reason each.",
        "3. Call `find_references` (or `get_site` / `find_components_like` if it isn't available), pick 2–3 different references, and commit to specs with a reason per value.",
        "4. Build with the project's components plus matched ones from `find_components_like` / `compare_components`; composition before polish; render every state.",
        "5. Screenshot desktop, tablet and phone (light/dark if shipped), run the audit script on each, and call `check_design` until the verdict is pass.",
        "6. Report the references used, your 3 most visible decisions with their mechanism, the check result, and what you couldn't verify.",
      ].join("\n");
      return {
        description: "Kesai design workflow",
        messages: [{ role: "user", content: { type: "text", text } }],
      };
    },
  );
}

/** Response for GET /design/audit.js on the MCP origin (Playwright scripts fetch it directly). */
export function auditScriptResponse(): Response {
  return new Response(AUDIT_SCRIPT, {
    status: 200,
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      "access-control-allow-origin": "*",
      "cache-control": "public, max-age=300",
      "x-kesai-audit-version": AUDIT_VERSION,
    },
  });
}
