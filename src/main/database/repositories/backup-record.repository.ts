import { createId } from "@paralleldrive/cuid2";
import { desc, eq } from "drizzle-orm";
import type { VaultDb } from "@main/database/connection";
import { backupRecords } from "@main/database/schema";

export type BackupRecordRow = typeof backupRecords.$inferSelect;

export interface CreateBackupRecordInput {
  workspaceId: string;
  backupType: "manual" | "auto" | "pre_migration" | "pre_restore";
  filePath: string;
  fileName: string;
  fileSize: number;
  sha256: string;
  integrityStatus?: string;
  notes?: string;
}

export function createBackupRecord(
  db: VaultDb,
  input: CreateBackupRecordInput
): BackupRecordRow {
  const row: typeof backupRecords.$inferInsert = {
    id: createId(),
    workspaceId: input.workspaceId,
    backupType: input.backupType,
    filePath: input.filePath,
    fileName: input.fileName,
    fileSize: input.fileSize,
    sha256: input.sha256,
    integrityStatus: input.integrityStatus ?? "verified",
    notes: input.notes ?? "",
    createdAt: new Date().toISOString(),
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
    .orderBy(desc(backupRecords.createdAt))
    .all();
}
