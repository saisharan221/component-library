/**
 * Compare sets (04.1): read `app.previews` + `app.libraries`, pick one canonical preview per
 * library per component type, and upsert `app.compare_sets` (stale types are removed).
 *
 * Usage:
 *   bun run compare [--dry-run] [--only=type1,type2] [--out=<dir>]
 *
 *   --dry-run   Read from the database and print the sets, write nothing.
 *   --only      Restrict to these component types.
 *   --out       Also dump compare.json there.
 */
import path from "node:path";
import { compareSets, inArray, libraries, not, previews, withDbClient } from "@cc/db";
import { buildCompareSets, type LibraryRank } from "./compare-sets.ts";
import { makeLogger, parseArgs, requireDatabaseUrl, writeJson } from "./lib/cli.ts";
import { excludedSet } from "./lib/upsert.ts";

const args = parseArgs(process.argv.slice(2));
const log = makeLogger("compare");
const url = requireDatabaseUrl("compare");

const sets = await withDbClient(
  url,
  async (db) => {
    const [previewRows, libraryRows] = await Promise.all([
      db
        .select({
          id: previews.id,
          librarySlug: previews.librarySlug,
          itemName: previews.itemName,
          componentType: previews.componentType,
          role: previews.role,
          adapter: previews.adapter,
        })
        .from(previews),
      db
        .select({
          slug: libraries.slug,
          name: libraries.name,
          featured: libraries.featured,
          rankingScore: libraries.rankingScore,
        })
        .from(libraries),
    ]);
    log(`read ${previewRows.length} previews, ${libraryRows.length} libraries`);
    const libs = new Map<string, LibraryRank>(libraryRows.map((l) => [l.slug, l]));
    const built = buildCompareSets(previewRows, libs).filter(
      (s) => !args.only || args.only.has(s.type),
    );

    if (args.dryRun) {
      log("dry run: skipping database writes");
      return built;
    }

    await db.transaction(async (tx) => {
      if (built.length) {
        await tx
          .insert(compareSets)
          .values(
            built.map((s) => ({
              type: s.type,
              label: s.label,
              entryIds: s.entryIds,
              adapters: s.adapters,
              libraryCount: s.libraryCount,
            })),
          )
          .onConflictDoUpdate({
            target: compareSets.type,
            set: excludedSet(compareSets, ["label", "entryIds", "adapters", "libraryCount"]),
          });
      }
      // A full run owns the whole table: drop types that no longer qualify.
      if (!args.only) {
        const keep = built.map((s) => s.type);
        await tx
          .delete(compareSets)
          .where(keep.length ? not(inArray(compareSets.type, keep)) : undefined);
      }
    });
    log(`upserted ${built.length} compare sets`);
    return built;
  },
  { max: 2 },
);

if (args.out) {
  const out = path.resolve(args.out);
  writeJson(out, "compare.json", { generatedAt: new Date().toISOString(), sets });
  log(`wrote ${path.join(out, "compare.json")}`);
}

console.log(`${sets.length} compare sets`);
for (const s of sets) {
  const extra = s.available > s.entryIds.length ? ` (${s.available} available)` : "";
  console.log(
    `  ${s.type.padEnd(14)} ${String(s.entryIds.length).padStart(2)} entries · ${s.adapters.join(", ")}${extra}`,
  );
}
