import { z } from "zod";

export interface VaultEntityCounts {
  projects: number;
  screenplays: number;
  scenes: number;
  characters: number;
  documents: number;
  ideas: number;
  attachments: number;
  backupRecords: number;
}

export interface VaultStatusResponse {
  isOpen: boolean;
  vaultId: string | null;
  vaultName: string | null;
  vaultPath: string | null;
  schemaVersion: number;
  workspaceId: string | null;
  workspaceName: string | null;
  counts: VaultEntityCounts;
}

export interface VaultIntegrityReport {
  ok: boolean;
  sqliteIntegrityOk: boolean;
  integrityMessages: string[];
  foreignKeyViolationsCount: number;
  checkedAttachments: number;
  missingAttachmentFiles: string[];
  orphanedAssetFiles: string[];
  checkedAt: string;
}

export const LegacyImportInputSchema = z.object({
  legacyDbPath: z.string().trim().min(1).max(1024),
  legacyStorageDir: z.string().trim().max(1024).optional(),
});

export type LegacyImportInput = z.infer<typeof LegacyImportInputSchema>;

export interface LegacyImportReport {
  legacyDbPath: string;
  importedCounts: Record<string, number>;
  totalImported: number;
  copiedAssets: number;
  missingAssets: number;
  integrityOk: boolean;
}

export interface SelectLegacyDbResponse {
  canceled: boolean;
  selectedPath: string | null;
  detectedStorageDir: string | null;
}

export interface RecoverySnapshotSummary {
  entityType: "screenplay" | "document";
  entityId: string;
  title: string;
  baseUpdatedAt: string;
  savedAt: string;
}

export const DismissRecoveryInputSchema = z.object({
  entityType: z.enum(["screenplay", "document"]),
  entityId: z.string().trim().min(1).max(128),
});

export type DismissRecoveryInput = z.infer<typeof DismissRecoveryInputSchema>;

export interface ExportVaultCopyResultDto {
  canceled: boolean;
  destinationPath: string | null;
  copiedAssetsCount: number;
  dbSizeBytes: number;
  integrityOk: boolean;
  error?: string;
}
