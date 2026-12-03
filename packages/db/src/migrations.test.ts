import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { MIGRATIONS_FOLDER } from "./migrate.ts";

interface JournalEntry {
  idx: number;
  tag: string;
  when: number;
  breakpoints: boolean;
}

interface Journal {
  version: string;
  dialect: string;
  entries: JournalEntry[];
}

describe("drizzle migrations", () => {
  it("has a valid journal matching every SQL file in packages/db/drizzle", () => {
    const journalPath = join(MIGRATIONS_FOLDER, "meta", "_journal.json");
    const journal = JSON.parse(readFileSync(journalPath, "utf8")) as Journal;

    expect(journal.dialect).toBe("postgresql");
    expect(journal.entries.length).toBeGreaterThan(0);

    const expectedSqlFiles = new Set<string>();
    for (const [i, entry] of journal.entries.entries()) {
      expect(entry.idx).toBe(i);
      expect(entry.tag).toMatch(/^\d{4}_[a-z0-9_]+$/);

      const sqlFile = `${entry.tag}.sql`;
      expectedSqlFiles.add(sqlFile);
      const sql = readFileSync(join(MIGRATIONS_FOLDER, sqlFile), "utf8").trim();
      expect(sql.length).toBeGreaterThan(0);
    }

    // Catch stray .sql files dropped into packages/db/drizzle without `db:generate` / `db:new`.
    const actualSqlFiles = readdirSync(MIGRATIONS_FOLDER).filter((f) => f.endsWith(".sql"));
    expect(new Set(actualSqlFiles)).toEqual(expectedSqlFiles);
  });
});
