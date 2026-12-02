// Landing FAQ (also suitable for FAQPage JSON-LD). Short, factual answers about Kesai.
import { site } from "../lib/site.ts";

export interface QA {
  q: string;
  a: string;
}

const NAME = site.SITE_NAME;

export const FAQ: readonly QA[] = [
  {
    q: "Is it free?",
    a: `Yes. Browsing, searching, comparing and sharing a shortlist link need no account. Connecting the hosted MCP server to your agent, or saving shortlists to an account, uses a free ${NAME} sign-in (OAuth, opened by your client on first use — no API key or credit card).`,
  },
  {
    q: "Do all listed libraries have live previews?",
    a: 'No. Every listed library is indexed with its licence and source, but only some have live previews so far. Libraries without them are marked "Indexed only" in search, and more are added as their components build and pass review.',
  },
  {
    q: "Where do the components come from?",
    a: "From each library's own public source: shadcn registries, npm packages and open-source HTML kits. For live previews we install the published version, build it and render it in its default styling.",
  },
  {
    q: "Are the previews real components or screenshots?",
    a: "Real. Each tile loads the built component in a sandboxed frame on a separate preview origin, so you can click, type and open it. Thumbnails stand in until you interact, to keep pages fast.",
  },
  {
    q: "How is this different from a component gallery?",
    a: "Galleries list single components. We put the same component from many libraries next to each other, live, with measured facts like file count, packages, size and the primitive it's built on.",
  },
  {
    q: "Can I use it with Claude, Cursor or another AI tool?",
    a: `Yes. Connect the hosted MCP server (${site.MCP_URL}) in Claude Code, Cursor, Codex, or VS Code — it opens a free OAuth sign-in automatically, with no manual API key. ${NAME} also publishes /llms.txt, /auth.md, and /.well-known/mcp/server-card.json.`,
  },
  {
    q: "Which licences do you show?",
    a: "Previews are built only from libraries with a clear open-source licence, plus a small reviewed list of source-available ones. Every view shows the licence, and every copy carries it in a header.",
  },
  {
    q: "Do you restyle libraries?",
    a: "No. Each library appears in its own styling. The optional theme toggle on compare pages shows registry components in your colours, and it's clearly labelled while on.",
  },
  {
    q: "How are entries ordered?",
    a: "Featured libraries first, then by the shadcn registry's ranking, then alphabetically. We never rank by taste or paid placement.",
  },
  {
    q: "What is it built on?",
    a: `${NAME} is a TanStack Start app on Cloudflare Workers, with the catalog in Supabase Postgres and sign-in by Clerk. Previews are built with Bun and served from their own origin.`,
  },
  {
    q: "How do I get my library listed, corrected or removed?",
    a: "Use the submit page to add a library, claim its page or opt out. Removal needs no reason.",
  },
  {
    q: "How often is it updated?",
    a: "The index and previews rebuild from source on a schedule, with pinned versions shown on each component page.",
  },
];
