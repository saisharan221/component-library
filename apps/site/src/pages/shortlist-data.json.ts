import { previews } from "@/lib/catalog";
import { toEntry } from "@/lib/compare";

// Every previewable entry keyed by id, fetched by /shortlist so shared links resolve on a static site.
export function GET() {
  return new Response(JSON.stringify(Object.fromEntries(previews().map((p) => [p.id, toEntry(p)]))), { headers: { "content-type": "application/json" } });
}
