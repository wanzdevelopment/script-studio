import { z } from "zod";
import { DOCUMENT_TYPES, type DocumentType } from "@shared/domain/enums";

export const ListDocumentsInputSchema = z
  .object({
    q: z.string().trim().max(200).optional(),
    projectId: z.string().trim().optional(),
    docType: z.string().trim().optional(),
    archived: z.boolean().optional().default(false),
  })
  .optional();

export type ListDocumentsInput = z.input<typeof ListDocumentsInputSchema>;

export const CreateDocumentInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  docType: z.enum(DOCUMENT_TYPES).default("custom"),
  projectId: z.string().trim().nullable().optional(),
  content: z.string().max(2_000_000).optional().default(""),
});

export type CreateDocumentInput = z.input<typeof CreateDocumentInputSchema>;

export const DocumentIdInputSchema = z.object({
  id: z.string().trim().min(1),
});

export const DeleteDocumentInputSchema = z.object({
  id: z.string().trim().min(1),
  permanent: z.boolean().optional().default(false),
});

export const UpdateDocumentInputSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1).max(200).optional(),
  docType: z.enum(DOCUMENT_TYPES).optional(),
  projectId: z.string().trim().nullable().optional(),
  content: z.string().max(2_000_000).optional(),
  isArchived: z.boolean().optional(),
  createVersion: z.boolean().optional(),
  versionLabel: z.string().trim().max(120).optional(),
  restoreVersionId: z.string().trim().optional(),
});

export type UpdateDocumentInput = z.infer<typeof UpdateDocumentInputSchema>;

export const UploadAttachmentInputSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(160),
  base64Data: z.string().min(1),
  projectId: z.string().trim().nullable().optional(),
  documentId: z.string().trim().nullable().optional(),
  noteId: z.string().trim().nullable().optional(),
  ideaId: z.string().trim().nullable().optional(),
  characterId: z.string().trim().nullable().optional(),
  altText: z.string().trim().max(300).optional().default(""),
});

export type UploadAttachmentInput = z.input<typeof UploadAttachmentInputSchema>;

export const DeleteAttachmentInputSchema = z.object({
  id: z.string().trim().min(1),
});

export interface AttachmentDto {
  id: string;
  workspaceId: string;
  projectId: string | null;
  documentId: string | null;
  fileName: string;
  mimeType: string;
  fileSize: number;
  storagePath: string;
  sha256: string;
  altText: string;
  assetUrl: string;
  createdAt: string;
}

export interface DocumentVersionDto {
  id: string;
  documentId: string;
  versionNumber: number;
  label: string;
  content: string;
  createdAt: string;
}

export interface DocumentListItemDto {
  id: string;
  workspaceId: string;
  projectId: string | null;
  projectTitle: string | null;
  docType: DocumentType | string;
  title: string;
  content: string;
  currentRevision: number;
  isArchived: boolean;
  archivedAt: string | null;
  deletedAt: string | null;
  lastOpenedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetailDto extends DocumentListItemDto {
  project: { id: string; title: string } | null;
  versions: DocumentVersionDto[];
  attachments: AttachmentDto[];
}

export interface ArchiveOverviewDto {
  archivedProjects: Array<{
    id: string;
    title: string;
    projectType: string;
    status: string;
    archivedAt: string | null;
    updatedAt: string;
  }>;
  trashedProjects: Array<{
    id: string;
    title: string;
    projectType: string;
    status: string;
    deletedAt: string | null;
    updatedAt: string;
  }>;
  archivedDocuments: Array<{
    id: string;
    title: string;
    docType: string;
    project: { id: string; title: string } | null;
    archivedAt: string | null;
    updatedAt: string;
  }>;
  trashedDocuments: Array<{
    id: string;
    title: string;
    docType: string;
    project: { id: string; title: string } | null;
    deletedAt: string | null;
    updatedAt: string;
  }>;
}
