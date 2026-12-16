import type Database from "better-sqlite3";

export function runInTransaction<T>(
  sqlite: Database.Database,
  fn: () => T
): T {
  const tx = sqlite.transaction(fn);
  return tx();
}
