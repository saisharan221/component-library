import fs from "node:fs";
import path from "node:path";
import { libraries, previewsFor, typeLabel } from "@/lib/catalog";

// Compact per-library item list for the "All items" table: n=name, t=type, i=install, c=component page id.
export function getStaticPaths() {
  return libraries().filter((l) => l.itemCount).map((l) => ({ params: { lib: l.slug }, props: { l } }));
}
function root() {
  let dir = process.cwd();
  while (!fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) dir = path.dirname(dir);
  return dir;
}
export function GET({ props }: { props: { l: ReturnType<typeof libraries>[number] } }) {
  const { l } = props;
  const file = path.join(root(), "packages/registry/data/items", `${l.slug}.json`);
  const items: { name: string; componentType: string; role: string }[] = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
  const previewed = new Set(previewsFor(l.slug).map((p) => p.item));
  const ref = (name: string) => (l.namespace && l.namespace !== "@shadcn" ? `${l.namespace}/${name}` : name);
  const out = items.map((it) => ({
    n: it.name,
    t: it.componentType === "other" ? it.role : typeLabel(it.componentType),
    i: `npx shadcn@latest add ${ref(it.name)}`,
    ...(previewed.has(it.name) ? { c: `${l.slug}/${it.name}` } : {}),
  }));
  return new Response(JSON.stringify(out), { headers: { "content-type": "application/json" } });
}
