import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import type {
  RecoverySnapshotSummary,
  VaultIntegrityReport,
  VaultStatusResponse,
} from "@shared/contracts/vault.contract";
import {
  closeVaultDatabase,
  openVaultDatabase,
  verifyDatabaseIntegrity,
  type VaultDb,
} from "@main/database/connection";
import { runMigrations } from "@main/database/migrator";
import { listAttachmentsByWorkspace } from "@main/database/repositories/attachment.repository";
import {
  ensureDefaultWorkspace,
  getWorkspaceEntityCounts,
} from "@main/database/repositories/workspace.repository";
import { resolveSafeAssetPath } from "@main/filesystem/asset-storage";
import { listRecoverySnapshots } from "@main/filesystem/recovery-journal";
import {
  ensureVaultLayout,
  updateVaultManifestSchemaVersion,
  type VaultManifest,
  type VaultPaths,
} from "@main/filesystem/vault-layout";
import { logger } from "@main/infrastructure/logger";

export interface ActiveVaultContext {
  paths: VaultPaths;
  manifest: VaultManifest;
  sqlite: Database.Database;
  db: VaultDb;
  workspaceId: string;
  workspaceName: string;
  userId: string;
}

function collectFilesRecursively(dir: string, baseDir = dir): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];

  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursively(full, baseDir));
    } else if (entry.isFile() && !entry.name.endsWith(".tmp")) {
      results.push(path.relative(baseDir, full).split(path.sep).join("/"));
    }
  }
  return results;
}

export class VaultService {
  private active: ActiveVaultContext | null = null;

  getActiveContext(): ActiveVaultContext | null {
    return this.active;
  }

  requireActiveContext(): ActiveVaultContext {
    if (!this.active) {
      throw new Error("No active Vault is currently open.");
    }
    return this.active;
  }

  openVault(
    vaultRoot: string,
    options?: {
      vaultName?: string;
      migrationsDir?: string;
    }
  ): VaultStatusResponse {
    const resolvedRoot = path.resolve(vaultRoot);
    if (this.active && this.active.paths.root === resolvedRoot) {
      return this.getStatus();
    }

    this.closeVault();

    const { paths, manifest } = ensureVaultLayout(resolvedRoot, {
      name: options?.vaultName,
    });

    const { sqlite, db } = openVaultDatabase(paths.dbFile);

    try {
      const migrationResult = runMigrations(sqlite, {
        migrationsDir: options?.migrationsDir,
        backupsDir: paths.backupsDir,
      });

      const updatedManifest = updateVaultManifestSchemaVersion(
        paths.manifestFile,
        migrationResult.currentVersion
      );

      const primary = ensureDefaultWorkspace(sqlite, db, {
        workspaceName: updatedManifest.name,
      });

      this.active = {
        paths,
        manifest: updatedManifest,
        sqlite,
        db,
        workspaceId: primary.workspaceId,
        workspaceName: primary.workspaceName,
        userId: primary.userId,
      };

      logger.info("Vault", "Opened Vault", {
        vaultPath: paths.root,
        schemaVersion: updatedManifest.schemaVersion,
        migrationsApplied: migrationResult.appliedCount,
      });

      return this.getStatus();
    } catch (err) {
      closeVaultDatabase(sqlite);
      throw err;
    }
  }

  refreshPrimaryWorkspace(): void {
    if (!this.active) return;
    const primary = ensureDefaultWorkspace(this.active.sqlite, this.active.db, {
      workspaceName: this.active.manifest.name,
    });
    this.active.workspaceId = primary.workspaceId;
    this.active.workspaceName = primary.workspaceName;
    this.active.userId = primary.userId;
  }

  closeVault(): void {
    if (!this.active) return;
    const closedPath = this.active.paths.root;
    closeVaultDatabase(this.active.sqlite);
    this.active = null;
    logger.info("Vault", "Closed Vault", { vaultPath: closedPath });
  }

  getStatus(): VaultStatusResponse {
    if (!this.active) {
      return {
        isOpen: false,
        vaultId: null,
        vaultName: null,
        vaultPath: null,
        schemaVersion: 0,
        workspaceId: null,
        workspaceName: null,
        counts: {
          projects: 0,
          screenplays: 0,
          scenes: 0,
          characters: 0,
          documents: 0,
          ideas: 0,
          attachments: 0,
          backupRecords: 0,
        },
      };
    }

    return {
      isOpen: true,
      vaultId: this.active.manifest.vaultId,
      vaultName: this.active.manifest.name,
      vaultPath: this.active.paths.root,
      schemaVersion: this.active.manifest.schemaVersion,
      workspaceId: this.active.workspaceId,
      workspaceName: this.active.workspaceName,
      counts: getWorkspaceEntityCounts(this.active.sqlite),
    };
  }

  verifyIntegrity(): VaultIntegrityReport {
    const ctx = this.requireActiveContext();
    const dbCheck = verifyDatabaseIntegrity(ctx.sqlite);

    const attachmentRows = listAttachmentsByWorkspace(ctx.db, ctx.workspaceId);
    const expectedPaths = new Set<string>();
    const missingAttachmentFiles: string[] = [];

    for (const att of attachmentRows) {
      expectedPaths.add(att.storagePath.replace(/\\/g, "/"));
      try {
        const fullPath = resolveSafeAssetPath(ctx.paths.assetsDir, att.storagePath);
        if (!fs.existsSync(fullPath)) {
          missingAttachmentFiles.push(att.storagePath);
        }
      } catch {
        missingAttachmentFiles.push(att.storagePath);
      }
    }

    const diskFiles = collectFilesRecursively(ctx.paths.assetsDir);
    const orphanedAssetFiles = diskFiles.filter((f) => !expectedPaths.has(f));

    return {
      ok: dbCheck.ok && missingAttachmentFiles.length === 0,
      sqliteIntegrityOk: dbCheck.ok,
      integrityMessages: dbCheck.integrityMessages,
      foreignKeyViolationsCount: dbCheck.foreignKeyViolations.length,
      checkedAttachments: attachmentRows.length,
      missingAttachmentFiles,
      orphanedAssetFiles,
      checkedAt: new Date().toISOString(),
    };
  }

  listRecovery(): RecoverySnapshotSummary[] {
    if (!this.active) return [];
    return listRecoverySnapshots(this.active.paths.recoveryDir).map((s) => ({
      entityType: s.entityType,
      entityId: s.entityId,
      title: s.title,
      baseUpdatedAt: s.baseUpdatedAt,
      savedAt: s.savedAt,
    }));
  }
}

export const vaultService = new VaultService();
