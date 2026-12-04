// The design tools over the real Worker app + MCP Streamable HTTP transport.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PLAYBOOK_VERSION } from "@cc/core/design-playbook";
import { createApp } from "../app.ts";
import { createMemorySites, type MemorySitesData } from "../sites.ts";
import { fakeFetch, fixtureCatalog, TEST_ENV } from "../testing.ts";
import { AUDIT_PATH, AUDIT_SCRIPT, AUDIT_VERSION } from "./audit.ts";

const ACCEPT = "application/json, text/event-stream";
const fixture = (name: string) =>
  readFileSync(join(import.meta.dir, "fixtures", "audits", `${name}.json`), "utf8");

// One approved find_references screen with measured specs, as published from tools/sites.
const SITES: MemorySitesData = {
  sites: [
    {
      slug: "grafana",
      name: "Grafana",
      url: "https://grafana.example",
      category: "observability",
      summary: "Fixture.",
      ossAlternativeTo: null,
      builtWith: [],
      position: 10,
    },
  ],
  screens: [
    {
      id: "grafana/dashboard",
      siteSlug: "grafana",
      slug: "dashboard",
      title: "Dashboard",
      imageLight: "sites/grafana/dashboard-light.webp",
      imageDark: null,
      sourceUrl: "https://grafana.example/d",
      capturedAt: "2026-12-01T00:00:00.000Z",
      reference: {
        status: "approved",
        patterns: ["dashboard"],
        mode: "platform",
        density: "dense",
        themes: ["dark"],
        why: ["Panels share one grid and one header height, so the eye scans across rows."],
        specs: {
          typeSizes: [12, 14, 16],
          fonts: ["Inter"],
          spacing: [4, 8, 16],
          radius: [2],
          accentCount: 1,
          method: {
            typeSizes: "dom",
            fonts: "dom",
            spacing: "dom",
            radius: "dom",
            accentCount: "dom",
          },
        },
      },
    },
  ],
  parts: [],
};

function setup() {
  const app = createApp({
    catalog: () => fixtureCatalog(),
    sites: () => createMemorySites(SITES),
    fetch: fakeFetch().fetch,
  });
  let id = 1;
  // biome-ignore lint/suspicious/noExplicitAny: JSON-RPC payloads are untyped in tests.
  const rpc = async (method: string, params?: unknown): Promise<any> => {
    const res = await app.request(
      "https://mcp.kesai.dev/mcp",
      {
        method: "POST",
        headers: { "content-type": "application/json", accept: ACCEPT },
        body: JSON.stringify({ jsonrpc: "2.0", id: id++, method, params }),
      },
      TEST_ENV,
    );
    expect(res.status).toBe(200);
    return res.json();
  };
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const body = await rpc("tools/call", { name, arguments: args });
    expect(body.error).toBeUndefined();
    return body.result as {
      isError?: boolean;
      content: { type: string; text: string }[];
      // biome-ignore lint/suspicious/noExplicitAny: structured tool output.
      structuredContent?: any;
    };
  };
  return { app, rpc, call };
}

describe("design tools on MCP", () => {
  test("connect-time instructions send agents to the playbook", async () => {
    const { rpc } = setup();
    const init = await rpc("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "t", version: "1" },
    });
    expect(init.result.instructions).toContain("call get_design_playbook");
    expect(init.result.instructions).toContain("check_design");
    // One coherent line for UI work: find_references is named once, inside the playbook route.
    expect(init.result.instructions.match(/find_references/g)).toHaveLength(1);
  });

  test("get_design_playbook returns the workflow, pattern and the audit URL for this host", async () => {
    const { call } = setup();
    const r = await call("get_design_playbook", { pattern: "dashboard" });
    expect(r.isError).toBeFalsy();
    const text = r.content[0]?.text ?? "";
    expect(text).toContain("## Pattern: dashboard");
    expect(text).toContain('find_references({ pattern: "dashboard"');
    expect(text).toContain(`https://mcp.kesai.dev${AUDIT_PATH}`);
    expect(r.structuredContent).toMatchObject({
      version: PLAYBOOK_VERSION,
      pattern: "dashboard",
      mode: "platform",
      auditVersion: AUDIT_VERSION,
    });
    const audit = await call("get_design_playbook", { section: "audit" });
    expect(audit.content[0]?.text).toContain(AUDIT_SCRIPT.slice(0, 40));
  });

  test("get_design_playbook rejects unknown patterns", async () => {
    const { rpc } = setup();
    const body = await rpc("tools/call", {
      name: "get_design_playbook",
      arguments: { pattern: "kanban" },
    });
    expect(body.result?.isError ?? !!body.error).toBe(true);
  });

  test("check_design scores real audits and returns CI-ready JSON", async () => {
    const { call } = setup();
    const r = await call("check_design", {
      audits: [fixture("slop-dashboard.desktop"), fixture("slop-dashboard.phone")],
      pattern: "dashboard",
      references: ["Linear inbox"],
    });
    expect(r.content[0]?.text).toStartWith("**FIX**");
    const data = r.structuredContent;
    expect(data.verdict).toBe("fix");
    expect(data.summary.exitCode).toBe(1);
    expect(data.findings.map((f: { id: string }) => f.id)).toContain("dashboard-template");
    expect(JSON.parse(r.content[1]?.text ?? "{}").verdict).toBe("fix");
  });

  test("check_design stays within the server's 64-element input cap for a full submission", async () => {
    const { call } = setup();
    const r = await call("check_design", {
      audits: ["desktop", "tablet", "phone"].map(() => fixture("strong-table.desktop")),
      pattern: "table",
      mode: "platform",
      dials: { density: "dense", expression: "quiet", theme: "light", shape: "soft" },
      specs: {
        typeSizes: [13, 14, 20],
        spacing: [4, 8, 12, 16, 24, 32],
        radius: [6, 8],
        accentCount: 1,
        fontFamilies: ["Inter Tight"],
        density: "dense",
      },
      primaryAction: "New invoice",
      references: ["Stripe invoices", "Linear issues"],
      states: ["empty", "no-results", "loading", "error", "long", "selected"],
      decisions: ["a → b → c", "d → e → f", "g → h → i"],
    });
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent.verdict).toBeDefined();
  });

  test("check_design compares the page with a named reference's measured specs", async () => {
    const { call } = setup();
    const r = await call("check_design", {
      audits: [fixture("strong-table.desktop")],
      pattern: "table",
      references: ["grafana/dashboard", "linear/issues"],
    });
    const findings = r.structuredContent.findings as {
      id: string;
      measured: string;
      lookAt?: string;
    }[];
    const spec = findings.find((f) => f.id === "spec-type");
    expect(spec?.measured).toContain("spec 12/14/16px");
    expect(spec?.measured).toContain("(vs Grafana Dashboard)");
    expect(spec?.lookAt).toContain(
      "Grafana Dashboard: type 12/14/16px (https://kesai.test/sites/grafana)",
    );
    expect(findings.find((f) => f.id === "spec-radius")?.lookAt).toContain("radius 2px");
    // A reference is a comparison, not a contract: no fails from its specs, and never its font.
    expect(
      findings
        .filter((f) => f.id.startsWith("spec-"))
        .every((f) => (f as { status?: string }).status !== "fail"),
    ).toBe(true);
    expect(findings.find((f) => f.id === "spec-fonts")).toBeUndefined();
    expect(r.structuredContent.missing.join(" ")).toContain(
      "Not find_references results: linear/issues",
    );
  });

  test("committed specs win over the reference's, and `fonts` is accepted", async () => {
    const { call } = setup();
    const r = await call("check_design", {
      audits: [fixture("strong-table.desktop")],
      references: ["grafana/dashboard"],
      specs: { typeSizes: [13, 14, 20], fonts: ["Inter Tight"], radius: [6, 8] },
      verbose: true,
    });
    const by = Object.fromEntries(
      (r.structuredContent.findings as { id: string; status: string; measured: string }[]).map(
        (f) => [f.id, f],
      ),
    );
    expect(by["spec-type"]?.measured).not.toContain("vs Grafana");
    expect(by["spec-fonts"]?.status).toBe("pass");
  });

  test("GET /design/audit.js serves the script cross-origin", async () => {
    const { app } = setup();
    const res = await app.request(`https://mcp.kesai.dev${AUDIT_PATH}`, {}, TEST_ENV);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("javascript");
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(await res.text()).toBe(AUDIT_SCRIPT);
  });

  test("design_ui prompt and resources", async () => {
    const { rpc } = setup();
    const p = await rpc("prompts/get", {
      name: "design_ui",
      arguments: { brief: "billing dashboard for a support team", pattern: "dashboard" },
    });
    const text = p.result.messages[0].content.text as string;
    expect(text).toContain('get_design_playbook({"pattern":"dashboard"})');
    expect(text).toContain("check_design");
    const list = await rpc("resources/list");
    const uris = list.result.resources.map((r: { uri: string }) => r.uri);
    expect(uris).toContain("kesai://design/playbook");
    const res = await rpc("resources/read", { uri: "kesai://design/audit.js" });
    expect(res.result.contents[0].text).toBe(AUDIT_SCRIPT);
  });
});
