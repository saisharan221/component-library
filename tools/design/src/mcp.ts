// Call the Kesai MCP tools in-process, the way a connected agent would, for benchmark runs.
//   bun run mcp instructions
//   bun run mcp get_design_playbook '{"pattern":"dashboard"}'
//   bun run mcp find_references '{"pattern":"dashboard","mode":"platform","density":"dense"}'
//   bun run mcp check_design '{"pattern":"dashboard","mode":"platform","references":["grafana/dashboard"]}' \
//     --render page.html [--viewports desktop,tablet,phone] [--themes light]
// `--render` captures the page in Chromium, runs the audit script on each viewport × theme and adds
// the audits (and console errors) to the arguments, so check_design resolves references and scores
// exactly as the hosted server does. Needs DATABASE_URL pointing at a database with the published
// site teardowns (`publish-sites --skip-upload`); no OAuth, nothing is sent anywhere.
import { parseArgs } from "node:util";
import { createApp } from "../../../apps/mcp/src/app.ts";
import { DESIGN_INSTRUCTIONS } from "../../../apps/mcp/src/design/tools.ts";
import { capture, type Theme, type ViewportName } from "./render.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    render: { type: "string" },
    viewports: { type: "string", default: "desktop,tablet,phone" },
    themes: { type: "string", default: "light" },
  },
});
const [tool, rawArgs = "{}"] = positionals;
if (!tool) {
  console.error("usage: bun run mcp <tool|instructions> '<json args>' [--render page.html]");
  process.exit(2);
}

const env = {
  DATABASE_URL: process.env.DATABASE_URL,
  SITE_URL: "https://kesai.dev",
  PREVIEW_ORIGIN: process.env.PREVIEW_ORIGIN ?? "https://previews.kesai.dev",
};
const app = createApp();

async function rpc(method: string, params: Record<string, unknown>) {
  const res = await app.request(
    "/mcp",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    },
    env,
  );
  return (await res.json()) as {
    result?: { content?: { type: string; text?: string }[]; instructions?: string };
    error?: unknown;
  };
}

if (tool === "instructions") {
  const init = await rpc("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "kesai-bench", version: "1" },
  });
  console.log(init.result?.instructions ?? DESIGN_INSTRUCTIONS);
  process.exit(0);
}

const args = JSON.parse(rawArgs) as Record<string, unknown>;
if (values.render) {
  const caps = await capture(values.render, {
    viewports: values.viewports?.split(",") as ViewportName[],
    themes: values.themes?.split(",") as Theme[],
  });
  args.audits = caps.map((c) => c.audit);
  if (args.console === undefined)
    args.console = [...new Set(caps.flatMap((c) => c.console))].slice(0, 10);
}
const out = await rpc("tools/call", { name: tool, arguments: args });
if (out.error) {
  console.error(JSON.stringify(out.error, null, 2));
  process.exit(1);
}
for (const part of out.result?.content ?? []) if (part.text) console.log(part.text);
