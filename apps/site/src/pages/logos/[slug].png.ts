import fs from "node:fs";
import path from "node:path";
import { libraries, logoFile } from "@/lib/catalog";

// Library marks (fetched at index time by packages/registry/scripts/logos.mjs), served as static files.
export function getStaticPaths() {
  return libraries().filter((l) => logoFile(l.slug)).map((l) => ({ params: { slug: l.slug } }));
}
export function GET({ params }: { params: { slug: string } }) {
  return new Response(new Uint8Array(fs.readFileSync(logoFile(params.slug)!)), { headers: { "content-type": "image/png" } });
}
