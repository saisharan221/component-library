// Append a line under a "## <section>" heading in MORNING.md: node scripts/note.mjs "Progress log" "text"
// A section name starting with "=" replaces the section body instead of appending.
import fs from "node:fs";
const [, , rawSection, ...rest] = process.argv;
const replace = rawSection.startsWith("=");
const section = rawSection.replace(/^=/, "");
const text = rest.join(" ");
const file = new URL("../MORNING.md", import.meta.url);
const lines = fs.readFileSync(file, "utf8").split("\n");
const start = lines.findIndex((l) => l.toLowerCase().startsWith(`## ${section.toLowerCase()}`));
if (start < 0) throw new Error(`no section ${section}`);
let end = lines.findIndex((l, i) => i > start && l.startsWith("## "));
if (end < 0) end = lines.length;
const body = replace ? [text] : [...lines.slice(start + 1, end).filter((l) => l.trim()), text];
lines.splice(start + 1, end - start - 1, ...body, "");
fs.writeFileSync(file, lines.join("\n"));
