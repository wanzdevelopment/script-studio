import { createId } from "@paralleldrive/cuid2";
import type Database from "better-sqlite3";
import { asc } from "drizzle-orm";
import type { VaultEntityCounts } from "@shared/contracts/vault.contract";
import type { VaultDb } from "@main/database/connection";
import { users, workspaces } from "@main/database/schema";

export interface PrimaryWorkspaceRecord {
  userId: string;
  workspaceId: string;
  workspaceName: string;
  displayName: string;
}

export function getPrimaryWorkspace(
  db: VaultDb
): PrimaryWorkspaceRecord | null {
  const ws = db
    .select()
    .from(workspaces)
    .orderBy(asc(workspaces.createdAt))
    .limit(1)
    .get();
  if (!ws) return null;

  const user = db.select().from(users).limit(1).get();
  return {
    userId: ws.userId,
    workspaceId: ws.id,
    workspaceName: ws.name,
    displayName: user?.displayName ?? "Writer",
  };
}

export function ensureDefaultWorkspace(
  sqlite: Database.Database,
  db: VaultDb,
  options?: { workspaceName?: string }
): PrimaryWorkspaceRecord {
  const existing = getPrimaryWorkspace(db);
  if (existing) {
    return existing;
  }

  const now = new Date().toISOString();
  const userId = createId();
  const workspaceId = createId();
  const workspaceName = options?.workspaceName || "My Script Studio";

  const createTx = sqlite.transaction(() => {
    db.insert(users)
      .values({
        id: userId,
        email: "local@scriptstudio.desktop",
        passwordHash: "",
        displayName: "Local Writer",
        uiLanguage: "vi",
        defaultWritingLanguage: "vi",
        defaultScriptFormat: "international",
        defaultPaperSize: "us_letter",
        defaultFont: "courier_prime",
        theme: "light",
        autosaveIntervalSec: 5,
        editorPrefsJson: "{}",
        shortcutsJson: "{}",
        exportPrefsJson: "{}",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    db.insert(workspaces)
      .values({
        id: workspaceId,
        userId,
        name: workspaceName,
        description: "Local desktop workspace",
        createdAt: now,
        updatedAt: now,
        revisionClock: 1,
        deviceId: "",
      })
      .run();
  });

  createTx();

  return {
    userId,
    workspaceId,
    workspaceName,
    displayName: "Local Writer",
  };
}

function countQuery(sqlite: Database.Database, sql: string): number {
  const row = sqlite.prepare(sql).get() as { count?: number } | undefined;
  return row?.count ?? 0;
}

export function getWorkspaceEntityCounts(
  sqlite: Database.Database
): VaultEntityCounts {
  return {
    projects: countQuery(
      sqlite,
      "SELECT COUNT(*) AS count FROM projects WHERE deleted_at IS NULL"
    ),
    screenplays: countQuery(
      sqlite,
      "SELECT COUNT(*) AS count FROM screenplays WHERE deleted_at IS NULL"
    ),
    scenes: countQuery(
      sqlite,
      "SELECT COUNT(*) AS count FROM scenes WHERE deleted_at IS NULL"
    ),
    characters: countQuery(
      sqlite,
      "SELECT COUNT(*) AS count FROM characters WHERE deleted_at IS NULL"
    ),
    documents: countQuery(
      sqlite,
      "SELECT COUNT(*) AS count FROM documents WHERE deleted_at IS NULL"
    ),
    ideas: countQuery(
      sqlite,
      "SELECT COUNT(*) AS count FROM ideas WHERE deleted_at IS NULL"
    ),
    attachments: countQuery(
      sqlite,
      "SELECT COUNT(*) AS count FROM attachments"
    ),
    backupRecords: countQuery(
      sqlite,
      "SELECT COUNT(*) AS count FROM backup_records"
    ),
  };
}
