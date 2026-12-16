import { z } from "zod";
import type { DualDialogueSide, ScriptElementType } from "@shared/domain/enums";

export const EXPORT_SCOPES = [
  "screenplay",
  "story_bible",
  "characters",
  "documents",
  "project",
] as const;
export type ExportScope = (typeof EXPORT_SCOPES)[number];

export const EXPORT_FORMATS = [
  "pdf",
  "fdx",
  "fountain",
  "docx",
  "txt",
  "zip",
] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const IMPORT_MODES = ["new_screenplay", "replace_screenplay"] as const;
export type ImportMode = (typeof IMPORT_MODES)[number];

export const IMPORT_DETECTED_FORMATS = [
  "fountain",
  "fdx",
  "docx",
  "pdf",
  "txt",
] as const;
export type ImportDetectedFormat = (typeof IMPORT_DETECTED_FORMATS)[number];

export const ExportToFileInputSchema = z.object({
  projectId: z.string().trim().min(1),
  scope: z.enum(EXPORT_SCOPES),
  format: z.enum(EXPORT_FORMATS),
  screenplayId: z.string().trim().min(1).optional(),
  documentId: z.string().trim().min(1).optional(),
  includeTitlePage: z.boolean().optional().default(true),
  targetPath: z.string().trim().min(1).max(1024).optional(),
});
export type ExportToFileInput = z.input<typeof ExportToFileInputSchema>;

export interface ExportToFileResultDto {
  canceled: boolean;
  savedPath: string | null;
  byteSize: number;
  pageCount?: number;
}

export interface SelectImportFileResponseDto {
  canceled: boolean;
  filePath: string | null;
  fileName: string | null;
}

export const PreviewImportFileInputSchema = z.object({
  filePath: z.string().trim().min(1).max(1024),
});
export type PreviewImportFileInput = z.input<
  typeof PreviewImportFileInputSchema
>;

export interface ImportPreviewDto {
  filePath: string;
  fileName: string;
  detectedFormat: ImportDetectedFormat;
  elementCount: number;
  sceneCount: number;
  wordCount: number;
  dualDialogueGroupCount: number;
  warning: string | null;
  sampleElements: Array<{
    type: ScriptElementType;
    content: string;
    dualDialogueSide?: DualDialogueSide;
  }>;
}

export const CommitImportFileInputSchema = z.object({
  projectId: z.string().trim().min(1),
  filePath: z.string().trim().min(1).max(1024),
  mode: z.enum(IMPORT_MODES),
  newScreenplayTitle: z.string().trim().max(200).optional(),
  targetScreenplayId: z.string().trim().min(1).optional(),
});
export type CommitImportFileInput = z.input<typeof CommitImportFileInputSchema>;

export interface CommitImportResultDto {
  screenplayId: string;
  title: string;
  elementCount: number;
  sceneCount: number;
  pageCount: number;
}
