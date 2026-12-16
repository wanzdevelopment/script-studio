import { z } from "zod";

export const BACKUP_TYPES = [
  "manual",
  "auto",
  "pre_migration",
  "pre_restore",
] as const;

export type BackupType = (typeof BACKUP_TYPES)[number];

export const BACKUP_INTEGRITY_STATUSES = [
  "verified",
  "corrupted",
  "missing",
  "unverified",
] as const;

export type BackupIntegrityStatus = (typeof BACKUP_INTEGRITY_STATUSES)[number];

export const BackupManifestFileEntrySchema = z.object({
  path: z.string().min(1),
  size: z.number().int().nonnegative(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/i),
});

export type BackupManifestFileEntry = z.infer<
  typeof BackupManifestFileEntrySchema
>;

export const BackupArchiveManifestSchema = z.object({
  formatVersion: z.literal(1),
  appVersion: z.string().min(1),
  vaultId: z.string().min(1),
  vaultName: z.string().min(1),
  schemaVersion: z.number().int().nonnegative(),
  workspaceId: z.string().min(1),
  backupType: z.enum(BACKUP_TYPES),
  createdAt: z.string().min(1),
  notes: z.string(),
  dbFile: BackupManifestFileEntrySchema,
  vaultManifestFile: BackupManifestFileEntrySchema,
  assets: z.array(BackupManifestFileEntrySchema),
  counts: z.object({
    projects: z.number().int().nonnegative(),
    screenplays: z.number().int().nonnegative(),
    scenes: z.number().int().nonnegative(),
    characters: z.number().int().nonnegative(),
    documents: z.number().int().nonnegative(),
    ideas: z.number().int().nonnegative(),
    attachments: z.number().int().nonnegative(),
    backupRecords: z.number().int().nonnegative(),
  }),
});

export type BackupArchiveManifest = z.infer<typeof BackupArchiveManifestSchema>;

export interface BackupRecordDto {
  id: string;
  workspaceId: string;
  backupType: BackupType;
  filePath: string;
  fileName: string;
  fileSize: number;
  sha256: string;
  integrityStatus: BackupIntegrityStatus;
  notes: string;
  createdAt: string;
  existsOnDisk: boolean;
}

export const CreateBackupInputSchema = z.object({
  backupType: z.enum(["manual", "auto", "pre_restore"]).default("manual"),
  notes: z.string().max(500).default(""),
  saveExternalCopy: z.boolean().default(false),
});

export type CreateBackupInput = z.input<typeof CreateBackupInputSchema>;

export const VerifyBackupInputSchema = z
  .object({
    backupId: z.string().min(1).optional(),
    filePath: z.string().trim().min(1).max(1024).optional(),
  })
  .refine((val) => Boolean(val.backupId || val.filePath), {
    message: "Either backupId or filePath must be provided.",
  });

export type VerifyBackupInput = z.infer<typeof VerifyBackupInputSchema>;

export const RestoreBackupInputSchema = z
  .object({
    backupId: z.string().min(1).optional(),
    filePath: z.string().trim().min(1).max(1024).optional(),
  })
  .refine((val) => Boolean(val.backupId || val.filePath), {
    message: "Either backupId or filePath must be provided.",
  });

export type RestoreBackupInput = z.infer<typeof RestoreBackupInputSchema>;

export const DeleteBackupInputSchema = z.object({
  backupId: z.string().min(1),
});

export type DeleteBackupInput = z.infer<typeof DeleteBackupInputSchema>;

export const ExportBackupCopyInputSchema = z.object({
  backupId: z.string().min(1),
});

export type ExportBackupCopyInput = z.infer<typeof ExportBackupCopyInputSchema>;

export interface CreateBackupResultDto {
  backup: BackupRecordDto;
  externalCopyPath: string | null;
  rotatedDeletedCount: number;
}

export interface SelectBackupFileResponseDto {
  canceled: boolean;
  filePath: string | null;
}

export interface BackupVerifyResultDto {
  ok: boolean;
  filePath: string;
  fileSize: number;
  archiveSha256: string;
  manifest: BackupArchiveManifest | null;
  dbIntegrityOk: boolean;
  dbIntegrityMessages: string[];
  foreignKeyViolationsCount: number;
  verifiedAssetsCount: number;
  errors: string[];
}

export interface RestoreBackupResultDto {
  ok: boolean;
  restoredFromPath: string;
  preRestoreBackup: BackupRecordDto | null;
  restoredAssetsCount: number;
  integrityOk: boolean;
  schemaVersion: number;
  errors: string[];
}

export interface ExportBackupCopyResultDto {
  canceled: boolean;
  destinationPath: string | null;
  fileSize: number;
  sha256: string;
}
