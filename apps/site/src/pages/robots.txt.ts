import { SITE_URL } from "../../../../site.config.ts";
// Allow everyone, AI crawlers included; keep the internal kit and per-visitor shortlist out.
const AI = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "CCBot", "Bytespider", "meta-externalagent"];
export function GET() {
  const body = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /_kit",
    "Disallow: /shortlist",
    "",
    ...AI.flatMap((ua) => [`User-agent: ${ua}`, "Allow: /", "Disallow: /_kit", "Disallow: /shortlist", ""]),
    `Sitemap: ${new URL("/sitemap-index.xml", SITE_URL)}`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8" } });
}
