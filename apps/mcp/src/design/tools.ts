// Design workflow on MCP: get_design_playbook, check_design, the design_ui prompt and two
// resources. Registered from server.ts with one call so it stays independent of other tool
// modules. Stateless: check_design only reads find_references records to resolve the references
// the agent names, so it can compare the rendered page with their measured specs.

import { MODES, PATTERN_GUIDES, PATTERNS, PLAYBOOK_VERSION } from "@cc/core/design-playbook";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { ReferenceRecord, SitesProvider } from "../sites.ts";
import { AUDIT_PATH, AUDIT_SCRIPT, AUDIT_VERSION } from "./audit.ts";
import {
  type CheckInput,
  checkDesign,
  type ResolvedRef,
  renderCheckResult,
  type Specs,
} from "./checks.ts";
import { renderPlaybook, SECTIONS } from "./render.ts";

export const DESIGN_TOOL_NAMES = ["get_design_playbook", "check_design"] as const;
export const DESIGN_PROMPT_NAMES = ["design_ui"] as const;
export const DESIGN_RESOURCE_URIS = ["kesai://design/playbook", "kesai://design/audit.js"] as const;

export const DEFAULT_AUDIT_URL = `https://mcp.kesai.dev${AUDIT_PATH}`;

/** Connect-time instruction line for UI work (covers find_references too). */
export const DESIGN_INSTRUCTIONS =
  'Before building or changing UI (a screen, page or layout), call get_design_playbook with its pattern and follow it: find_references for real shipped screens (study the mechanisms; never copy their screenshots, logos or brand), specs from them with a reason per value, real components, every state, then check_design on the rendered page until it passes. If the user names a style direction ("sharp, dense, technical", "soft, very rounded, calm"), pass it as `direction`.';

/** Find the find_references records an agent named (`site/screen`, or a site slug). */
export async function resolveReferences(
  provider: SitesProvider | undefined,
  names: readonly string[],
  siteUrl: string,
): Promise<{ resolved: ResolvedRef[]; unknown: string[] }> {
  if (!names.length || !provider?.configured) return { resolved: [], unknown: [] };
  const all: ReferenceRecord[] = await provider.listReferences();
  const resolved: ResolvedRef[] = [];
  const unknown: string[] = [];
  for (const raw of names) {
    const key = raw
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\/[^/]+\/sites\//, "");
    const [siteKey, screenKey] = key.split(/[/\s:]+/);
    const hit =
      all.find((r) => r.site.slug === siteKey && r.screen.slug === screenKey) ??
      (screenKey ? undefined : all.find((r) => r.site.slug === siteKey)) ??
      all.find((r) => `${r.site.name} ${r.screen.title}`.toLowerCase() === key);
    if (!hit) {
      unknown.push(raw);
      continue;
    }
    const s = hit.screen.specs;
    const specs: Specs | null = s
      ? {
          typeSizes: s.typeSizes,
          spacing: s.spacing,
          radius: s.radius,
          accentCount: s.accentCount,
          fontFamilies: s.fonts,
          density: hit.screen.density ?? undefined,
        }
      : null;
    resolved.push({
      id: `${hit.site.slug}/${hit.screen.slug}`,
      name: `${hit.site.name} ${hit.screen.title}`,
      url: `${siteUrl.replace(/\/+$/, "")}/sites/${encodeURIComponent(hit.site.slug)}`,
      specs,
    });
  }
  return { resolved, unknown };
}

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

const characterSchema = z
  .object({
    decision: z
      .string()
      .min(8)
      .max(300)
      .describe("The one distinctive decision for this screen, from the domain or a reference."),
    reason: z.string().max(300).optional(),
    hero: z
      .string()
      .max(80)
      .optional()
      .describe(
        "Text of the figure that should be the largest type, if the decision is about scale.",
      ),
    accent: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .optional()
      .describe("#rrggbb the decision relies on, if it is about colour."),
  })
  .describe("The Character step: one distinctive decision, checked for being visible.");

const shapeSchema = z
  .object({
    style: z
      .enum(["sharp", "middle", "round"])
      .describe(
        "The one shape style for every control and container: sharp (0–2px), middle (a crisp, visibly rounded middle), round (pill actions, soft ≥12px containers).",
      ),
    radii: z
      .array(z.number().nonnegative().max(100))
      .max(4)
      .optional()
      .describe(
        "The radii the style uses (px, pills aside), largest first, e.g. outer and nested.",
      ),
    from: z
      .string()
      .max(160)
      .optional()
      .describe(
        "Where the style comes from: a reference (`site/screen`), the user's direction or a product trait. Not density.",
      ),
    reason: z.string().max(300).optional(),
  })
  .describe("The Shape step: one shape style, applied throughout, never mixed.");

const compositionSchema = z
  .array(
    z.object({
      decision: z
        .string()
        .min(8)
        .max(240)
        .describe(
          "Where something sits or what leads, e.g. `Reassign sits on the overloaded agent's row`.",
        ),
      from: z.string().max(160).optional().describe("The reference it comes from (`site/screen`)."),
    }),
  )
  .max(4)
  .describe("The Composition step: 2–3 placement decisions, each from a reference.");

const specsSchema = z
  .object({
    character: characterSchema.optional(),
    shape: shapeSchema.optional(),
    composition: compositionSchema.optional(),
    typeSizes: z.array(z.number().positive().max(200)).max(8).optional(),
    spacing: z.array(z.number().nonnegative().max(400)).max(8).optional(),
    radius: z.array(z.number().nonnegative().max(100)).max(4).optional(),
    accentCount: z.number().int().min(0).max(6).optional(),
    fontFamilies: z.array(z.string().min(1).max(60)).max(3).optional(),
    fonts: z
      .array(z.string().min(1).max(60))
      .max(3)
      .optional()
      .describe("Same as fontFamilies (find_references spelling)."),
    density: z.enum(["dense", "balanced", "airy"]).optional(),
  })
  .describe(
    "`character`, `shape` and `composition` (always): your Character decision, shape style and placement decisions. Size values only if you changed them from your main reference: committed specs in px (find_references `specs` format); without them the first reference's measured specs are used.",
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
    overlaps: z
      .number()
      .int()
      .min(0)
      .max(100)
      .optional()
      .describe("Text or cards covered by / colliding with another element."),
    clippedText: z
      .number()
      .int()
      .min(0)
      .max(100)
      .optional()
      .describe("Text cut off by its container, or tables scrolling with no visible cue."),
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

export function registerDesignTools(
  server: McpServer,
  deps: { auditUrl?: string; sites?: SitesProvider; siteUrl?: string } = {},
): void {
  const auditUrl = deps.auditUrl ?? DEFAULT_AUDIT_URL;
  const siteUrl = deps.siteUrl ?? "https://kesai.dev";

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
        direction: z
          .string()
          .max(120)
          .optional()
          .describe(
            "The user's style direction, if they gave one, e.g. `sharp, dense, technical`, `soft, very rounded, calm` or free text. Omit it to pick from the brief and references.",
          ),
      },
      annotations: { title: "Get design playbook", ...READ_ONLY, openWorldHint: false },
    },
    async (args) => {
      const text = renderPlaybook({
        pattern: args.pattern,
        mode: args.mode,
        section: args.section,
        auditUrl,
        direction: args.direction,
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
          direction: args.direction ?? null,
        },
      };
    },
  );

  server.registerTool(
    "check_design",
    {
      title: "Check rendered design",
      description:
        "Scores a rendered UI for AI-slop tells, task priority, accessibility basics and drift from your committed specs. Run the playbook's audit script in your browser on each viewport × theme and pass the returned JSON strings in `audits` (or `selfReport` without a browser), plus the page's console errors in `console`. Returns verdict fix | incomplete | pass, findings with measured values, fixes, references to look at and component swaps, plus what is still unverified. Input is capped at 64 JSON values in total: send what you have.",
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
          .describe(
            "find_references results you used, as `site/screen` (e.g. `grafana/dashboard`).",
          ),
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
        console: z
          .array(
            z.union([
              z.string().max(500),
              z.object({
                type: z.string().max(20).optional(),
                level: z.string().max(20).optional(),
                text: z.string().max(500).optional(),
                message: z.string().max(500).optional(),
                url: z.string().max(300).optional(),
              }),
            ]),
          )
          .max(10)
          .optional()
          .describe(
            "Console errors captured while rendering (page.on('console') of type error + page.on('pageerror')), as plain strings (`{ type, text }` also accepted). Up to 10; they count toward the 64-value input cap. Errors fail `console-errors`.",
          ),
        verbose: z.boolean().default(false).describe("Include passing checks."),
      },
      annotations: { title: "Check rendered design", ...READ_ONLY, openWorldHint: false },
    },
    async (args) => {
      const input = args as CheckInput & { specs?: Specs & { fonts?: string[] } };
      if (input.specs?.fonts && !input.specs.fontFamilies) {
        const { fonts, ...rest } = input.specs;
        input.specs = { ...rest, fontFamilies: fonts };
      }
      let refs: Awaited<ReturnType<typeof resolveReferences>> = { resolved: [], unknown: [] };
      try {
        refs = await resolveReferences(deps.sites, input.references ?? [], siteUrl);
      } catch {
        // References are optional context: a database hiccup must not block the check.
      }
      const out = checkDesign({ ...input, resolvedRefs: refs.resolved, unknownRefs: refs.unknown });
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
        direction: z
          .string()
          .max(120)
          .optional()
          .describe("Style direction, e.g. `soft, very rounded, calm`. Optional."),
      },
    },
    (args) => {
      const pattern = (PATTERNS as readonly string[]).includes(args.pattern ?? "")
        ? args.pattern
        : undefined;
      const mode = args.mode === "website" || args.mode === "platform" ? args.mode : undefined;
      const direction = args.direction?.trim() || undefined;
      const call = JSON.stringify({
        ...(pattern ? { pattern } : {}),
        ...(mode ? { mode } : {}),
        ...(direction ? { direction } : {}),
      });
      const text = [
        `Build this UI so it doesn't look generated: ${args.brief}`,
        "",
        `1. Call \`get_design_playbook(${call === "{}" ? "" : call})\`${pattern ? "" : " with the closest pattern"} and follow its steps in order.`,
        "2. Write the brief (who, the one job, frequency, mode, what only this product does) and set the dials with a reason each.",
        "3. Call `find_references` (`get_site` / `find_components_like` only if it returns none), pick 2–3 different references, and start your specs from their measured specs, with a reason per value.",
        "4. Build with the project's components plus matched ones from `find_components_like` / `compare_components`; composition before polish; render every state.",
        "5. Screenshot desktop, tablet and phone (light/dark if shipped), run the audit script on each, and call `check_design` with the references as `site/screen` until the verdict is pass.",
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
