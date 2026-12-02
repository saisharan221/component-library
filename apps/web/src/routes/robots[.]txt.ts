import { createFileRoute } from "@tanstack/react-router";
import { site } from "../lib/site.ts";

const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-User",
  "Claude-SearchBot",
  "PerplexityBot",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
];

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: () => {
        const siteUrl = site.SITE_URL.replace(/\/+$/, "");
        const body = [
          "User-agent: *",
          "Content-Signal: ai-train=no, search=yes, ai-input=yes",
          "Allow: /",
          "Disallow: /api/",
          "Disallow: /shortlist",
          "",
          ...AI_CRAWLERS.flatMap((agent) => [`User-agent: ${agent}`, "Allow: /", ""]),
          `Agentmap: ${siteUrl}/.well-known/ai-catalog.json`,
          `Sitemap: ${siteUrl}/sitemap.xml`,
          "",
        ].join("\n");
        return new Response(body, {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
