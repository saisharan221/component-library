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

  // Production was built with `db:push` before migrations existed, and a migration may meet tables
  // an earlier draft created by hand: every statement must be safe to run on a database that
  // already has what it creates, and must never drop anything.
  const statements = (file: string) =>
    readFileSync(join(MIGRATIONS_FOLDER, file), "utf8")
      .split("--> statement-breakpoint")
      .map((s) =>
        s
          .split("\n")
          .filter((l) => !l.trim().startsWith("--"))
          .join("\n")
          .trim(),
      )
      .filter(Boolean);
  const files = readdirSync(MIGRATIONS_FOLDER).filter((f) => f.endsWith(".sql"));

  it("guards every statement so re-running on an existing database changes nothing", () => {
    for (const file of files) {
      for (const st of statements(file)) {
        const where = `${file}: ${st.slice(0, 70)}`;
        if (/^CREATE (SCHEMA|TABLE|INDEX|UNIQUE INDEX)\b/i.test(st)) {
          expect(st, where).toMatch(/^CREATE (\w+ ){1,2}IF NOT EXISTS/i);
        } else if (/ADD CONSTRAINT/i.test(st)) {
          expect(st, where).toMatch(/^DO \$\$[\s\S]*duplicate_object/i);
        } else if (/^ALTER TABLE/i.test(st)) {
          expect(st, where).toMatch(/ADD COLUMN IF NOT EXISTS/i);
        } else {
          expect(st, where).toMatch(/^(DO \$\$|REVOKE|GRANT)/i);
        }
        expect(st, `${where}: never drops`).not.toMatch(/\bDROP\b/i);
      }
    }
  });

  it("grants to the Worker roles only when they exist", () => {
    for (const file of files) {
      for (const st of statements(file)) {
        if (/kesai_(web_rw|mcp_ro)/.test(st)) expect(st, file).toMatch(/pg_roles/);
      }
    }
  });
});
