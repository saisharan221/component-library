import { SITE_NAME } from "../../../../site.config.ts";

// Every copy of someone else's code starts with who made it, under which licence, and where it lives.
export interface CreditInfo {
  library: string;
  author: string | null;
  licence: string;
  source: string | null;
  item: string;
}

export function creditHeader(c: CreditInfo, lang: "js" | "html" | "css" = "js") {
  const lines = [
    `${c.item} from ${c.library}${c.author ? ` by ${c.author}` : ""}`,
    `Licence: ${c.licence}`,
    c.source ? `Source: ${c.source}` : null,
    `Found via ${SITE_NAME}. Keep this notice when you reuse the code.`,
  ].filter(Boolean) as string[];
  if (lang === "html") return `<!--\n  ${lines.join("\n  ")}\n-->\n`;
  return `/*\n * ${lines.join("\n * ")}\n */\n`;
}

export interface SourceFile {
  path: string;
  content: string;
}

/** All of an item's files as one paste-able block, each with its path, under one credit header. */
export function bundleSource(credit: CreditInfo, files: SourceFile[], lang: "js" | "html" = "js") {
  const body = files.map((f) => (files.length > 1 ? `${lang === "html" ? `<!-- ${f.path} -->` : `// ${f.path}`}\n${f.content.trim()}\n` : f.content.trim() + "\n")).join("\n");
  return creditHeader(credit, lang) + "\n" + body;
}
