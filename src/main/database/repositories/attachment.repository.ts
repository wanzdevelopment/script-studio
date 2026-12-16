import { createId } from "@paralleldrive/cuid2";
import { desc, eq } from "drizzle-orm";
import type { VaultDb } from "@main/database/connection";
import { attachments } from "@main/database/schema";

export type AttachmentRow = typeof attachments.$inferSelect;

export interface CreateAttachmentInput {
  id?: string;
  workspaceId: string;
  projectId?: string | null;
  documentId?: string | null;
  noteId?: string | null;
  ideaId?: string | null;
  characterId?: string | null;
  fileName: string;
  mimeType: string;
  fileSize: number;
  storagePath: string;
  sha256: string;
  altText?: string;
}

export function createAttachmentRecord(
  db: VaultDb,
  input: CreateAttachmentInput
): AttachmentRow {
  const row: typeof attachments.$inferInsert = {
    id: input.id ?? createId(),
    workspaceId: input.workspaceId,
    projectId: input.projectId ?? null,
    documentId: input.documentId ?? null,
    noteId: input.noteId ?? null,
    ideaId: input.ideaId ?? null,
    characterId: input.characterId ?? null,
    fileName: input.fileName,
    mimeType: input.mimeType,
    fileSize: input.fileSize,
    storagePath: input.storagePath,
    sha256: input.sha256,
    altText: input.altText ?? "",
    createdAt: new Date().toISOString(),
  };

  db.insert(attachments).values(row).run();
  return row as AttachmentRow;
}

export function findAttachmentById(
  db: VaultDb,
  attachmentId: string
): AttachmentRow | undefined {
  return db
    .select()
    .from(attachments)
    .where(eq(attachments.id, attachmentId))
    .get();
}

export function listAttachmentsByWorkspace(
  db: VaultDb,
  workspaceId: string
): AttachmentRow[] {
  return db
    .select()
    .from(attachments)
    .where(eq(attachments.workspaceId, workspaceId))
    .orderBy(desc(attachments.createdAt))
    .all();
}

export function deleteAttachmentById(
  db: VaultDb,
  attachmentId: string
): boolean {
  const result = db
    .delete(attachments)
    .where(eq(attachments.id, attachmentId))
    .run();
  return result.changes > 0;
}
