import { createId } from "@paralleldrive/cuid2";
import { and, desc, eq, isNull } from "drizzle-orm";
import type {
  AttachmentDto,
  CreateDocumentInput,
  DocumentDetailDto,
  DocumentListItemDto,
  ListDocumentsInput,
  UpdateDocumentInput,
  UploadAttachmentInput,
} from "@shared/contracts/document.contract";
import {
  createAttachmentRecord,
  deleteAttachmentById,
  findAttachmentById,
} from "@main/database/repositories/attachment.repository";
import {
  attachments,
  documents,
  documentVersions,
  projects,
} from "@main/database/schema";
import { runInTransaction } from "@main/database/transaction";
import { deleteAssetFile, saveAssetFile } from "@main/filesystem/asset-storage";
import { clearRecoverySnapshot } from "@main/filesystem/recovery-journal";
import { includesViCI } from "@main/services/text-search";
import type { ActiveVaultContext } from "@main/services/vault.service";

function mapAttachmentDto(row: typeof attachments.$inferSelect): AttachmentDto {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    projectId: row.projectId,
    documentId: row.documentId,
    fileName: row.fileName,
    mimeType: row.mimeType,
    fileSize: row.fileSize,
    storagePath: row.storagePath,
    sha256: row.sha256,
    altText: row.altText,
    assetUrl: `ss-asset://attachment/${row.id}`,
    createdAt: row.createdAt,
  };
}

export function listDocuments(
  ctx: ActiveVaultContext,
  input?: ListDocumentsInput
): DocumentListItemDto[] {
  const archived = input?.archived ?? false;
  const projectId = (input?.projectId ?? "").trim();
  const docType = (input?.docType ?? "").trim();
  const q = (input?.q ?? "").trim();

  const rows = ctx.db
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.workspaceId, ctx.workspaceId),
        isNull(documents.deletedAt),
        eq(documents.isArchived, archived)
      )
    )
    .orderBy(desc(documents.updatedAt))
    .all();

  const projRows = ctx.db
    .select({ id: projects.id, title: projects.title })
    .from(projects)
    .where(eq(projects.workspaceId, ctx.workspaceId))
    .all();
  const projectTitleMap = new Map(projRows.map((p) => [p.id, p.title]));

  return rows
    .filter((d) => {
      if (projectId && projectId !== "all") {
        if (projectId === "unassigned" && d.projectId !== null) return false;
        if (projectId !== "unassigned" && d.projectId !== projectId) return false;
      }
      if (docType && docType !== "all" && d.docType !== docType) return false;
      if (q && !includesViCI(d.title, q) && !includesViCI(d.content, q)) {
        return false;
      }
      return true;
    })
    .map((d) => ({
      id: d.id,
      workspaceId: d.workspaceId,
      projectId: d.projectId,
      projectTitle: d.projectId ? projectTitleMap.get(d.projectId) ?? null : null,
      docType: d.docType,
      title: d.title,
      content: d.content,
      currentRevision: d.currentRevision,
      isArchived: d.isArchived,
      archivedAt: d.archivedAt,
      deletedAt: d.deletedAt,
      lastOpenedAt: d.lastOpenedAt,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    }));
}

export function createDocument(
  ctx: ActiveVaultContext,
  input: CreateDocumentInput
): DocumentDetailDto {
  if (input.projectId) {
    const proj = ctx.db
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(
          eq(projects.id, input.projectId),
          eq(projects.workspaceId, ctx.workspaceId),
          isNull(projects.deletedAt)
        )
      )
      .get();
    if (!proj) throw new Error("Linked project not found");
  }

  const now = new Date().toISOString();
  const docId = createId();

  runInTransaction(ctx.sqlite, () => {
    ctx.db
      .insert(documents)
      .values({
        id: docId,
        workspaceId: ctx.workspaceId,
        projectId: input.projectId ?? null,
        docType: input.docType ?? "custom",
        title: input.title,
        content: input.content ?? "",
        formatMetaJson: "{}",
        currentRevision: 1,
        isArchived: false,
        lastOpenedAt: now,
        createdAt: now,
        updatedAt: now,
        revisionClock: 1,
      })
      .run();

    ctx.db
      .insert(documentVersions)
      .values({
        id: createId(),
        documentId: docId,
        versionNumber: 1,
        label: "v1",
        content: input.content ?? "",
        createdAt: now,
      })
      .run();
  });

  const detail = getDocumentDetail(ctx, docId);
  if (!detail) throw new Error("Failed to load created document");
  return detail;
}

export function getDocumentDetail(
  ctx: ActiveVaultContext,
  documentId: string
): DocumentDetailDto | null {
  const existing = ctx.db
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.id, documentId),
        eq(documents.workspaceId, ctx.workspaceId)
      )
    )
    .get();
  if (!existing) return null;

  const now = new Date().toISOString();
  ctx.db
    .update(documents)
    .set({ lastOpenedAt: now })
    .where(eq(documents.id, documentId))
    .run();

  const linkedProject = existing.projectId
    ? ctx.db
        .select({ id: projects.id, title: projects.title })
        .from(projects)
        .where(eq(projects.id, existing.projectId))
        .get() ?? null
    : null;

  const versions = ctx.db
    .select()
    .from(documentVersions)
    .where(eq(documentVersions.documentId, existing.id))
    .orderBy(desc(documentVersions.versionNumber))
    .all();

  const docAttachments = ctx.db
    .select()
    .from(attachments)
    .where(eq(attachments.documentId, existing.id))
    .orderBy(desc(attachments.createdAt))
    .all();

  return {
    id: existing.id,
    workspaceId: existing.workspaceId,
    projectId: existing.projectId,
    projectTitle: linkedProject?.title ?? null,
    docType: existing.docType,
    title: existing.title,
    content: existing.content,
    currentRevision: existing.currentRevision,
    isArchived: existing.isArchived,
    archivedAt: existing.archivedAt,
    deletedAt: existing.deletedAt,
    lastOpenedAt: now,
    createdAt: existing.createdAt,
    updatedAt: existing.updatedAt,
    project: linkedProject,
    versions,
    attachments: docAttachments.map(mapAttachmentDto),
  };
}

export function updateDocument(
  ctx: ActiveVaultContext,
  input: UpdateDocumentInput
): DocumentDetailDto {
  const existing = ctx.db
    .select()
    .from(documents)
    .where(
      and(eq(documents.id, input.id), eq(documents.workspaceId, ctx.workspaceId))
    )
    .get();
  if (!existing) throw new Error("Document not found");

  if (input.projectId) {
    const proj = ctx.db
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(
          eq(projects.id, input.projectId),
          eq(projects.workspaceId, ctx.workspaceId),
          isNull(projects.deletedAt)
        )
      )
      .get();
    if (!proj) throw new Error("Linked project not found");
  }

  const latestVersion = ctx.db
    .select()
    .from(documentVersions)
    .where(eq(documentVersions.documentId, existing.id))
    .orderBy(desc(documentVersions.versionNumber))
    .limit(1)
    .get();

  const now = new Date().toISOString();

  runInTransaction(ctx.sqlite, () => {
    if (input.restoreVersionId) {
      const target = ctx.db
        .select()
        .from(documentVersions)
        .where(
          and(
            eq(documentVersions.id, input.restoreVersionId),
            eq(documentVersions.documentId, existing.id)
          )
        )
        .get();
      if (!target) throw new Error("Document version not found");

      const nextRev =
        (latestVersion?.versionNumber ?? existing.currentRevision) + 1;

      ctx.db
        .insert(documentVersions)
        .values({
          id: createId(),
          documentId: existing.id,
          versionNumber: nextRev,
          label: `Restored from v${target.versionNumber}`,
          content: target.content,
          createdAt: now,
        })
        .run();

      ctx.db
        .update(documents)
        .set({
          content: target.content,
          currentRevision: nextRev,
          updatedAt: now,
          revisionClock: existing.revisionClock + 1,
        })
        .where(eq(documents.id, existing.id))
        .run();
    } else {
      let nextRevision = existing.currentRevision;
      const nextContent =
        input.content !== undefined ? input.content : existing.content;

      if (input.createVersion) {
        nextRevision =
          (latestVersion?.versionNumber ?? existing.currentRevision) + 1;
        ctx.db
          .insert(documentVersions)
          .values({
            id: createId(),
            documentId: existing.id,
            versionNumber: nextRevision,
            label: input.versionLabel?.trim() || `v${nextRevision}`,
            content: nextContent,
            createdAt: now,
          })
          .run();
      }

      ctx.db
        .update(documents)
        .set({
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.docType !== undefined ? { docType: input.docType } : {}),
          ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
          ...(input.content !== undefined ? { content: input.content } : {}),
          ...(input.isArchived !== undefined
            ? {
                isArchived: input.isArchived,
                archivedAt: input.isArchived ? now : null,
              }
            : {}),
          currentRevision: nextRevision,
          updatedAt: now,
          revisionClock: existing.revisionClock + 1,
        })
        .where(eq(documents.id, existing.id))
        .run();
    }
  });

  clearRecoverySnapshot(ctx.paths.recoveryDir, "document", existing.id);

  const updated = getDocumentDetail(ctx, existing.id);
  if (!updated) throw new Error("Document not found after update");
  return updated;
}

export function restoreDocument(
  ctx: ActiveVaultContext,
  documentId: string
): DocumentDetailDto {
  const existing = ctx.db
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.id, documentId),
        eq(documents.workspaceId, ctx.workspaceId)
      )
    )
    .get();
  if (!existing) throw new Error("Document not found");

  const now = new Date().toISOString();
  ctx.db
    .update(documents)
    .set({
      deletedAt: null,
      isArchived: false,
      archivedAt: null,
      updatedAt: now,
      revisionClock: existing.revisionClock + 1,
    })
    .where(eq(documents.id, documentId))
    .run();

  return getDocumentDetail(ctx, documentId)!;
}

export async function deleteDocument(
  ctx: ActiveVaultContext,
  documentId: string,
  permanent = false
): Promise<{ deleted: true; permanent: boolean }> {
  const existing = ctx.db
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.id, documentId),
        eq(documents.workspaceId, ctx.workspaceId)
      )
    )
    .get();
  if (!existing) throw new Error("Document not found");

  if (!permanent) {
    const now = new Date().toISOString();
    ctx.db
      .update(documents)
      .set({
        deletedAt: now,
        updatedAt: now,
        revisionClock: existing.revisionClock + 1,
      })
      .where(eq(documents.id, documentId))
      .run();
    return { deleted: true, permanent: false };
  }

  const docAttachments = ctx.db
    .select()
    .from(attachments)
    .where(eq(attachments.documentId, existing.id))
    .all();

  runInTransaction(ctx.sqlite, () => {
    for (const att of docAttachments) {
      deleteAttachmentById(ctx.db, att.id);
    }
    ctx.db.delete(documents).where(eq(documents.id, existing.id)).run();
  });

  for (const att of docAttachments) {
    await deleteAssetFile(ctx.paths.assetsDir, att.storagePath);
  }

  clearRecoverySnapshot(ctx.paths.recoveryDir, "document", existing.id);
  return { deleted: true, permanent: true };
}

export async function uploadAttachment(
  ctx: ActiveVaultContext,
  input: UploadAttachmentInput
): Promise<AttachmentDto> {
  if (input.projectId) {
    const proj = ctx.db
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(
          eq(projects.id, input.projectId),
          eq(projects.workspaceId, ctx.workspaceId)
        )
      )
      .get();
    if (!proj) throw new Error("Project not found");
  }

  if (input.documentId) {
    const doc = ctx.db
      .select({ id: documents.id })
      .from(documents)
      .where(
        and(
          eq(documents.id, input.documentId),
          eq(documents.workspaceId, ctx.workspaceId)
        )
      )
      .get();
    if (!doc) throw new Error("Document not found");
  }

  const cleanBase64 = input.base64Data.includes(",")
    ? input.base64Data.split(",").pop() ?? ""
    : input.base64Data;
  const buffer = Buffer.from(cleanBase64, "base64");
  if (buffer.byteLength === 0) {
    throw new Error("Empty file payload");
  }

  const saved = await saveAssetFile(ctx.paths.assetsDir, {
    workspaceId: ctx.workspaceId,
    mimeType: input.mimeType,
    buffer,
  });

  const record = createAttachmentRecord(ctx.db, {
    workspaceId: ctx.workspaceId,
    projectId: input.projectId ?? null,
    documentId: input.documentId ?? null,
    noteId: input.noteId ?? null,
    ideaId: input.ideaId ?? null,
    characterId: input.characterId ?? null,
    fileName: input.fileName,
    mimeType: input.mimeType,
    fileSize: saved.fileSize,
    storagePath: saved.storagePath,
    sha256: saved.sha256,
    altText: input.altText ?? "",
  });

  return mapAttachmentDto(record);
}

export async function deleteAttachment(
  ctx: ActiveVaultContext,
  attachmentId: string
): Promise<{ deleted: true }> {
  const existing = findAttachmentById(ctx.db, attachmentId);
  if (!existing || existing.workspaceId !== ctx.workspaceId) {
    throw new Error("Attachment not found");
  }

  runInTransaction(ctx.sqlite, () => {
    ctx.sqlite
      .prepare(
        "UPDATE projects SET cover_image_attachment_id = NULL WHERE workspace_id = ? AND cover_image_attachment_id = ?"
      )
      .run(ctx.workspaceId, existing.id);
    deleteAttachmentById(ctx.db, existing.id);
  });

  await deleteAssetFile(ctx.paths.assetsDir, existing.storagePath);
  return { deleted: true };
}
