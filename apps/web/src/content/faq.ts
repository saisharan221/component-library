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
    a: `Yes. ${NAME} is free to browse and compare with no account, no API key and no daily limit. Signing in is only needed to save shortlists to your account or submit a library.`,
  },
  {
    q: "Where do the components come from?",
    a: "From each library's own public source: shadcn registries, npm packages and open-source HTML kits. We install the published version, build it and render it in its default styling.",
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
    a: `Yes. Every component page can copy a ready prompt with the install command, the source and the credit header, and ${NAME} publishes /llms.txt and a sitemap so agents can find pages directly.`,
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
