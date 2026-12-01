import fs from "node:fs";
import path from "node:path";

/** Cap text at max characters on a word boundary, with an ellipsis when cut. */
export function capText(text: string, max: number) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const at = cut.lastIndexOf(" ");
  return (at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,.;:·-]+$/, "") + "…";
}

let cached: string | undefined;
/** When the underlying data was last generated (manifest, else today). */
export function dataDate() {
  if (cached) return cached;
  let dir = process.cwd();
  while (!fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) dir = path.dirname(dir);
  const manifest = path.join(dir, "apps/previews/dist/manifest.json");
  try {
    cached = JSON.parse(fs.readFileSync(manifest, "utf8")).generatedAt ?? new Date().toISOString();
  } catch {
    cached = new Date().toISOString();
  }
  return cached!;
}
