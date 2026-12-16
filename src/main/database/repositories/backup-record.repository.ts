import { createId } from "@paralleldrive/cuid2";
import { and, desc, eq, sql } from "drizzle-orm";
import type { VaultDb } from "@main/database/connection";
import { backupRecords } from "@main/database/schema";

export type BackupRecordRow = typeof backupRecords.$inferSelect;

export interface CreateBackupRecordInput {
  id?: string;
  workspaceId: string;
  backupType: "manual" | "auto" | "pre_migration" | "pre_restore";
  filePath: string;
  fileName: string;
  fileSize: number;
  sha256: string;
  integrityStatus?: string;
  notes?: string;
  createdAt?: string;
}

export function createBackupRecord(
  db: VaultDb,
  input: CreateBackupRecordInput
): BackupRecordRow {
  const row: typeof backupRecords.$inferInsert = {
    id: input.id ?? createId(),
    workspaceId: input.workspaceId,
    backupType: input.backupType,
    filePath: input.filePath,
    fileName: input.fileName,
    fileSize: input.fileSize,
    sha256: input.sha256,
    integrityStatus: input.integrityStatus ?? "verified",
    notes: input.notes ?? "",
    createdAt: input.createdAt ?? new Date().toISOString(),
  };

  db.insert(backupRecords).values(row).run();
  return row as BackupRecordRow;
}

export function listBackupRecordsByWorkspace(
  db: VaultDb,
  workspaceId: string
): BackupRecordRow[] {
  return db
    .select()
    .from(backupRecords)
    .where(eq(backupRecords.workspaceId, workspaceId))
    .orderBy(desc(backupRecords.createdAt), sql`rowid DESC`)
    .all();
}

export function getBackupRecordById(
  db: VaultDb,
  workspaceId: string,
  id: string
): BackupRecordRow | undefined {
  return db
    .select()
    .from(backupRecords)
    .where(and(eq(backupRecords.id, id), eq(backupRecords.workspaceId, workspaceId)))
    .get();
}

export function updateBackupRecordIntegrity(
  db: VaultDb,
  workspaceId: string,
  id: string,
  integrityStatus: string
): void {
  db.update(backupRecords)
    .set({ integrityStatus })
    .where(and(eq(backupRecords.id, id), eq(backupRecords.workspaceId, workspaceId)))
    .run();
}

export function deleteBackupRecord(
  db: VaultDb,
  workspaceId: string,
  id: string
): void {
  db.delete(backupRecords)
    .where(and(eq(backupRecords.id, id), eq(backupRecords.workspaceId, workspaceId)))
    .run();
}

export function listBackupRecordsByType(
  db: VaultDb,
  workspaceId: string,
  backupType: "manual" | "auto" | "pre_migration" | "pre_restore"
): BackupRecordRow[] {
  return db
    .select()
    .from(backupRecords)
    .where(
      and(
        eq(backupRecords.workspaceId, workspaceId),
        eq(backupRecords.backupType, backupType)
      )
    )
    .orderBy(desc(backupRecords.createdAt), sql`rowid DESC`)
    .all();
}
