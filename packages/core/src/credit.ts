// Every copy of someone else's code starts with who made it, under which licence, and where it lives.

export interface CreditInfo {
  library: string;
  author: string | null;
  licence: string;
  source: string | null;
  item: string;
}

export type CreditLang = "js" | "html" | "css";

export interface SourceFile {
  path: string;
  content: string;
}

/** A comment block crediting the original author. `siteName` is the directory's public name. */
export function creditHeader(
  credit: CreditInfo,
  siteName: string,
  lang: CreditLang = "js",
): string {
  const lines = [
    `${credit.item} from ${credit.library}${credit.author ? ` by ${credit.author}` : ""}`,
    `Licence: ${credit.licence}`,
    credit.source ? `Source: ${credit.source}` : null,
    `Found via ${siteName}. Keep this notice when you reuse the code.`,
  ].filter((line): line is string => line !== null);
  if (lang === "html") return `<!--\n  ${lines.join("\n  ")}\n-->\n`;
  return `/*\n * ${lines.join("\n * ")}\n */\n`;
}

/** All of an item's files as one paste-able block, each with its path, under one credit header. */
export function bundleSource(
  credit: CreditInfo,
  files: readonly SourceFile[],
  siteName: string,
  lang: "js" | "html" = "js",
): string {
  const multiple = files.length > 1;
  const body = files
    .map((file) => {
      const content = `${file.content.trim()}\n`;
      if (!multiple) return content;
      const label = lang === "html" ? `<!-- ${file.path} -->` : `// ${file.path}`;
      return `${label}\n${content}`;
    })
    .join("\n");
  return `${creditHeader(credit, siteName, lang)}\n${body}`;
}
