import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createId } from "@paralleldrive/cuid2";
import type Database from "better-sqlite3";
import { app } from "electron";

export interface MigrationRunResult {
  appliedCount: number;
  currentVersion: number;
  appliedNames: string[];
  preMigrationBackupPath: string | null;
}

export function resolveMigrationsDir(): string {
  if (app?.isPackaged) {
    return path.join(process.resourcesPath, "migrations");
  }

  const candidates = [
    path.resolve(app?.getAppPath?.() ?? process.cwd(), "resources", "migrations"),
    path.resolve(__dirname, "../../resources/migrations"),
    path.resolve(process.cwd(), "resources", "migrations"),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return candidates[0];
}

function sha256Text(content: string): string {
  return crypto.createHash("sha256").update(content, "utf-8").digest("hex");
}

function createPreMigrationBackup(
  sqlite: Database.Database,
  backupsDir: string
): string | null {
  try {
    fs.mkdirSync(backupsDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const targetPath = path.join(backupsDir, `pre-migration-${stamp}.sqlite`);
    // Flush WAL and copy consistently via VACUUM INTO (synchronous and atomic on SQLite >= 3.27)
    const escapedPath = targetPath.replace(/'/g, "''");
    sqlite.exec(`VACUUM INTO '${escapedPath}'`);
    return targetPath;
  } catch {
    return null;
  }
}

export function runMigrations(
  sqlite: Database.Database,
  options?: {
    migrationsDir?: string;
    backupsDir?: string;
  }
): MigrationRunResult {
  const migrationsDir = options?.migrationsDir ?? resolveMigrationsDir();
  if (!fs.existsSync(migrationsDir)) {
    throw new Error(`Migrations directory not found: ${migrationsDir}`);
  }

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS _schema_migrations (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL UNIQUE,
      checksum TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = sqlite
    .prepare("SELECT name, checksum FROM _schema_migrations ORDER BY name ASC")
    .all() as Array<{ name: string; checksum: string }>;
  const appliedMap = new Map(appliedRows.map((r) => [r.name, r.checksum]));

  const sqlFiles = fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
    .map((entry) => entry.name)
    .sort();

  const pending: Array<{ name: string; sql: string; checksum: string }> = [];

  for (const fileName of sqlFiles) {
    const fullPath = path.join(migrationsDir, fileName);
    const sql = fs.readFileSync(fullPath, "utf-8");
    const checksum = sha256Text(sql);

    const existingChecksum = appliedMap.get(fileName);
    if (existingChecksum !== undefined) {
      if (existingChecksum !== checksum) {
        throw new Error(
          `Migration checksum mismatch for "${fileName}". Database cannot safely continue.`
        );
      }
      continue;
    }

    pending.push({ name: fileName, sql, checksum });
  }

  let preMigrationBackupPath: string | null = null;
  if (pending.length > 0 && appliedRows.length > 0 && options?.backupsDir) {
    preMigrationBackupPath = createPreMigrationBackup(sqlite, options.backupsDir);
  }

  const insertStmt = sqlite.prepare(
    "INSERT INTO _schema_migrations (id, name, checksum, applied_at) VALUES (?, ?, ?, ?)"
  );

  const appliedNames: string[] = [];
  for (const migration of pending) {
    const applyTx = sqlite.transaction(() => {
      sqlite.exec(migration.sql);
      insertStmt.run(
        createId(),
        migration.name,
        migration.checksum,
        new Date().toISOString()
      );
    });
    applyTx();
    appliedNames.push(migration.name);
  }

  const totalApplied = sqlite
    .prepare("SELECT COUNT(*) AS count FROM _schema_migrations")
    .get() as { count: number };

  return {
    appliedCount: appliedNames.length,
    currentVersion: totalApplied.count,
    appliedNames,
    preMigrationBackupPath,
  };
}
