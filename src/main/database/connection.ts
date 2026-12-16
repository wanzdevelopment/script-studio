import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { schema } from "@main/database/schema";

export type VaultDb = BetterSQLite3Database<typeof schema>;

export interface VaultDatabaseConnection {
  sqlite: Database.Database;
  db: VaultDb;
}

export interface DatabaseIntegrityResult {
  ok: boolean;
  integrityMessages: string[];
  foreignKeyViolations: Array<Record<string, unknown>>;
}

export function openVaultDatabase(dbPath: string): VaultDatabaseConnection {
  const sqlite = new Database(dbPath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("synchronous = FULL");
  sqlite.pragma("busy_timeout = 5000");

  const db = drizzle(sqlite, { schema });
  return { sqlite, db };
}

export function verifyDatabaseIntegrity(
  sqlite: Database.Database
): DatabaseIntegrityResult {
  const integrityRows = sqlite.pragma("integrity_check") as Array<{
    integrity_check?: string;
  }>;
  const integrityMessages = integrityRows
    .map((r) => r.integrity_check ?? "")
    .filter(Boolean);

  const foreignKeyViolations = sqlite.pragma("foreign_key_check") as Array<
    Record<string, unknown>
  >;

  const integrityOk =
    integrityMessages.length === 1 &&
    integrityMessages[0].toLowerCase() === "ok";

  return {
    ok: integrityOk && foreignKeyViolations.length === 0,
    integrityMessages,
    foreignKeyViolations,
  };
}

export function closeVaultDatabase(sqlite: Database.Database): void {
  if (!sqlite.open) return;
  try {
    sqlite.pragma("wal_checkpoint(TRUNCATE)");
  } catch {
    // Ignore checkpoint errors if database was opened read-only or closing under error
  }
  sqlite.close();
}
