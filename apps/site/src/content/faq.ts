// Landing FAQ (also emitted as FAQPage JSON-LD). Short, factual answers to what people ask AI.
import { SITE_NAME } from "../../../../site.config.ts";

export const FAQ = [
  { q: "Is it free?", a: `Yes. ${SITE_NAME} is free to use with no account, no API key and no daily limit. Copy any install command or code you find.` },
  { q: "Where do the components come from?", a: "From each library's own public source: shadcn registries, npm packages and open-source HTML kits. We install the published version, build it and render it in its default styling." },
  { q: "Are the previews real components or screenshots?", a: "Real. Each tile loads the built component in a sandboxed frame. You can click, type and open it. Thumbnails stand in until you interact, to keep pages fast." },
  { q: "How is this different from 21st.dev or devlibraries?", a: "Those are catalogues of single components. We put the same component from many libraries next to each other, live, with measured facts like file count, packages and the primitive it's built on." },
  { q: "Can I use it with Claude, Cursor or another AI tool?", a: "Yes. Every component page has \"Copy for Claude\", which copies a ready prompt with the install command, the source and the credit header." },
  { q: "Which licences do you show?", a: "Previews are built only from libraries with a clear open-source licence, plus a small reviewed list of source-available ones. Every view shows the licence, and every copy carries it in a header." },
  { q: "Do you restyle libraries?", a: "No. Each library appears in its own styling. The optional \"My theme\" toggle on compare pages shows registry components in your colours, and it's clearly labelled while on." },
  { q: "How are entries ordered?", a: "Featured libraries first, then by the shadcn registry's ranking, then alphabetically. We never rank by taste or promotion." },
  { q: "How do I get my library listed, corrected or removed?", a: "Use the opt-out page. We answer within 48 hours, and removal needs no reason." },
  { q: "How often is it updated?", a: "The index and previews rebuild from source on a schedule, with pinned versions shown on each component page." },
];
