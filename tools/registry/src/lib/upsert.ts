import { sql } from "@cc/db";

type SQL = ReturnType<typeof sql.raw>;

interface NamedColumn {
  name: string;
}

/**
 * Build an `onConflictDoUpdate({ set })` object that copies each listed column from the
 * proposed row (`excluded.<column>`), plus `updated_at = now()`.
 */
export function excludedSet<T extends object, K extends keyof T & string>(
  table: T,
  keys: readonly K[],
): Record<K | "updatedAt", SQL> {
  const set = {} as Record<K | "updatedAt", SQL>;
  for (const key of keys) {
    const column = table[key] as unknown as NamedColumn;
    set[key] = sql.raw(`excluded."${column.name}"`);
  }
  set.updatedAt = sql`now()`;
  return set;
}
