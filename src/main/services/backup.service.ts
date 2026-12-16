import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createId } from "@paralleldrive/cuid2";
import Database from "better-sqlite3";
import JSZip from "jszip";
import { BRAND_CONFIG } from "@shared/config/brand";
import type { AppConfigResponse } from "@shared/contracts/app-config.contract";
import {
  BackupArchiveManifestSchema,
  type BackupArchiveManifest,
  type BackupIntegrityStatus,
  type BackupManifestFileEntry,
  type BackupRecordDto,
  type BackupType,
  type BackupVerifyResultDto,
  type CreateBackupResultDto,
  type RestoreBackupInput,
  type RestoreBackupResultDto,
  type VerifyBackupInput,
} from "@shared/contracts/backup.contract";
import type { ExportVaultCopyResultDto } from "@shared/contracts/vault.contract";
import { verifyDatabaseIntegrity } from "@main/database/connection";
import {
  createBackupRecord,
  deleteBackupRecord,
  getBackupRecordById,
  listBackupRecordsByType,
  listBackupRecordsByWorkspace,
  updateBackupRecordIntegrity,
  type BackupRecordRow,
} from "@main/database/repositories/backup-record.repository";
import { getWorkspaceEntityCounts } from "@main/database/repositories/workspace.repository";
import { ensureVaultLayout } from "@main/filesystem/vault-layout";
import { logger } from "@main/infrastructure/logger";
import type { ActiveVaultContext, VaultService } from "@main/services/vault.service";

function sha256Buffer(data: Buffer): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function sha256File(filePath: string): string {
  return sha256Buffer(fs.readFileSync(filePath));
}

export function writeBufferAtomically(filePath: string, data: Buffer): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  const fd = fs.openSync(tmpPath, "w");
  try {
    fs.writeFileSync(fd, data);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, filePath);
}

function isStrictSubPath(parentDir: string, targetPath: string): boolean {
  const resolvedParent = path.resolve(parentDir);
  const resolvedTarget = path.resolve(targetPath);
  return resolvedTarget.startsWith(resolvedParent + path.sep);
}

function assertSafeRelativeZipPath(relPath: string): void {
  if (!relPath || relPath.includes("\0") || relPath.includes("\\")) {
    throw new Error(`Unsafe zip entry path: "${relPath}"`);
  }
  if (path.posix.isAbsolute(relPath) || /^[a-zA-Z]:/.test(relPath)) {
    throw new Error(`Absolute zip entry path rejected: "${relPath}"`);
  }
  const segments = relPath.split("/");
  for (const seg of segments) {
    if (!seg || seg === "." || seg === "..") {
      throw new Error(`Path traversal zip entry rejected: "${relPath}"`);
    }
  }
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

  return results.sort();
}

function normalizeBackupType(raw: string): BackupType {
  if (
    raw === "manual" ||
    raw === "auto" ||
    raw === "pre_migration" ||
    raw === "pre_restore"
  ) {
    return raw;
  }
  return "manual";
}

function normalizeIntegrityStatus(
  raw: string,
  existsOnDisk: boolean
): BackupIntegrityStatus {
  if (!existsOnDisk) return "missing";
  if (
    raw === "verified" ||
    raw === "corrupted" ||
    raw === "missing" ||
    raw === "unverified"
  ) {
    return raw;
  }
  return "unverified";
}

function toBackupRecordDto(row: BackupRecordRow): BackupRecordDto {
  const existsOnDisk = fs.existsSync(row.filePath);
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    backupType: normalizeBackupType(row.backupType),
    filePath: row.filePath,
    fileName: row.fileName,
    fileSize: row.fileSize,
    sha256: row.sha256,
    integrityStatus: normalizeIntegrityStatus(row.integrityStatus, existsOnDisk),
    notes: row.notes,
    createdAt: row.createdAt,
    existsOnDisk,
  };
}

function allocateBackupFilePath(
  backupsDir: string,
  backupType: BackupType
): { fileName: string; filePath: string } {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const baseName = `script-studio-${backupType}-${stamp}`;
  let candidateName = `${baseName}.ssbackup.zip`;
  let candidatePath = path.join(backupsDir, candidateName);
  let counter = 1;

  while (fs.existsSync(candidatePath)) {
    candidateName = `${baseName}-${counter}.ssbackup.zip`;
    candidatePath = path.join(backupsDir, candidateName);
    counter += 1;
  }

  return { fileName: candidateName, filePath: candidatePath };
}

function removeWalSidecarFiles(dbPath: string): void {
  for (const suffix of ["-wal", "-shm"]) {
    const sidecar = `${dbPath}${suffix}`;
    if (fs.existsSync(sidecar)) {
      fs.rmSync(sidecar, { force: true });
    }
  }
}

export function listVaultBackups(ctx: ActiveVaultContext): BackupRecordDto[] {
  return listBackupRecordsByWorkspace(ctx.db, ctx.workspaceId).map(toBackupRecordDto);
}

export function rotateAutoBackups(
  ctx: ActiveVaultContext,
  maxAutoBackups: number
): number {
  const keepCount = Math.max(1, Math.min(100, Math.round(maxAutoBackups)));
  const autoRows = listBackupRecordsByType(ctx.db, ctx.workspaceId, "auto");
  if (autoRows.length <= keepCount) {
    return 0;
  }

  let deletedCount = 0;
  const obsolete = autoRows.slice(keepCount);
  for (const row of obsolete) {
    try {
      if (isStrictSubPath(ctx.paths.backupsDir, row.filePath) && fs.existsSync(row.filePath)) {
        fs.unlinkSync(row.filePath);
      }
      deleteBackupRecord(ctx.db, ctx.workspaceId, row.id);
      deletedCount += 1;
    } catch (err) {
      logger.warn("Backup", "Failed to rotate obsolete auto backup", {
        backupId: row.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return deletedCount;
}

export async function createVaultBackup(
  vaultSvc: VaultService,
  options?: {
    backupType?: "manual" | "auto" | "pre_restore";
    notes?: string;
    externalCopyPath?: string | null;
    maxAutoBackups?: number;
  }
): Promise<CreateBackupResultDto> {
  const ctx = vaultSvc.requireActiveContext();
  const backupType = options?.backupType ?? "manual";
  const notes = options?.notes?.trim() ?? "";

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-backup-"));
  try {
    const tempDbPath = path.join(tempDir, "script-studio.sqlite");
    const escapedTempDb = tempDbPath.replace(/'/g, "''");

    ctx.sqlite.exec(`VACUUM INTO '${escapedTempDb}'`);

    const tempSqlite = new Database(tempDbPath, { readonly: true });
    try {
      const dbIntegrity = verifyDatabaseIntegrity(tempSqlite);
      if (!dbIntegrity.ok) {
        throw new Error(
          `Database integrity check failed before backup: ${dbIntegrity.integrityMessages.join("; ")}`
        );
      }
    } finally {
      tempSqlite.close();
    }

    const dbBuf = fs.readFileSync(tempDbPath);
    const dbEntry: BackupManifestFileEntry = {
      path: "script-studio.sqlite",
      size: dbBuf.length,
      sha256: sha256Buffer(dbBuf),
    };

    const manifestBuf = fs.readFileSync(ctx.paths.manifestFile);
    const vaultManifestEntry: BackupManifestFileEntry = {
      path: "vault.json",
      size: manifestBuf.length,
      sha256: sha256Buffer(manifestBuf),
    };

    const zip = new JSZip();
    zip.file("script-studio.sqlite", dbBuf);
    zip.file("vault.json", manifestBuf);

    const assetRelPaths = collectFilesRecursively(ctx.paths.assetsDir);
    const assetEntries: BackupManifestFileEntry[] = [];

    for (const relPath of assetRelPaths) {
      assertSafeRelativeZipPath(relPath);
      const fullAssetPath = path.join(ctx.paths.assetsDir, relPath);
      const assetBuf = fs.readFileSync(fullAssetPath);
      zip.file(`assets/${relPath}`, assetBuf);
      assetEntries.push({
        path: relPath,
        size: assetBuf.length,
        sha256: sha256Buffer(assetBuf),
      });
    }

    const counts = getWorkspaceEntityCounts(ctx.sqlite);
    const createdAt = new Date().toISOString();
    const archiveManifest: BackupArchiveManifest = {
      formatVersion: 1,
      appVersion: BRAND_CONFIG.version,
      vaultId: ctx.manifest.vaultId,
      vaultName: ctx.manifest.name,
      schemaVersion: ctx.manifest.schemaVersion,
      workspaceId: ctx.workspaceId,
      backupType,
      createdAt,
      notes,
      dbFile: dbEntry,
      vaultManifestFile: vaultManifestEntry,
      assets: assetEntries,
      counts,
    };

    zip.file("manifest.json", JSON.stringify(archiveManifest, null, 2));

    const archiveBuf = await zip.generateAsync({
      type: "nodebuffer",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    });

    const archiveSha256 = sha256Buffer(archiveBuf);
    fs.mkdirSync(ctx.paths.backupsDir, { recursive: true });
    const { fileName, filePath } = allocateBackupFilePath(
      ctx.paths.backupsDir,
      backupType
    );

    writeBufferAtomically(filePath, archiveBuf);

    let externalCopyPath: string | null = null;
    if (options?.externalCopyPath) {
      const resolvedExt = path.resolve(options.externalCopyPath);
      writeBufferAtomically(resolvedExt, archiveBuf);
      externalCopyPath = resolvedExt;
    }

    const row = createBackupRecord(ctx.db, {
      workspaceId: ctx.workspaceId,
      backupType,
      filePath,
      fileName,
      fileSize: archiveBuf.length,
      sha256: archiveSha256,
      integrityStatus: "verified",
      notes,
      createdAt,
    });

    let rotatedDeletedCount = 0;
    if (backupType === "auto" && options?.maxAutoBackups !== undefined) {
      rotatedDeletedCount = rotateAutoBackups(ctx, options.maxAutoBackups);
    }

    logger.info("Backup", "Created Vault backup archive", {
      backupId: row.id,
      backupType,
      fileName,
      fileSize: archiveBuf.length,
      assetsCount: assetEntries.length,
    });

    return {
      backup: toBackupRecordDto(row),
      externalCopyPath,
      rotatedDeletedCount,
    };
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

export async function verifyBackupArchive(
  filePath: string
): Promise<BackupVerifyResultDto> {
  const resolvedPath = path.resolve(filePath);
  const errors: string[] = [];

  if (!fs.existsSync(resolvedPath)) {
    return {
      ok: false,
      filePath: resolvedPath,
      fileSize: 0,
      archiveSha256: "",
      manifest: null,
      dbIntegrityOk: false,
      dbIntegrityMessages: [],
      foreignKeyViolationsCount: 0,
      verifiedAssetsCount: 0,
      errors: [`Backup file not found: ${resolvedPath}`],
    };
  }

  let archiveBuf: Buffer;
  try {
    archiveBuf = fs.readFileSync(resolvedPath);
  } catch (err) {
    return {
      ok: false,
      filePath: resolvedPath,
      fileSize: 0,
      archiveSha256: "",
      manifest: null,
      dbIntegrityOk: false,
      dbIntegrityMessages: [],
      foreignKeyViolationsCount: 0,
      verifiedAssetsCount: 0,
      errors: [err instanceof Error ? err.message : String(err)],
    };
  }

  const fileSize = archiveBuf.length;
  const archiveSha256 = sha256Buffer(archiveBuf);

  if (fileSize === 0) {
    return {
      ok: false,
      filePath: resolvedPath,
      fileSize: 0,
      archiveSha256,
      manifest: null,
      dbIntegrityOk: false,
      dbIntegrityMessages: [],
      foreignKeyViolationsCount: 0,
      verifiedAssetsCount: 0,
      errors: ["Backup archive is empty (0 bytes)."],
    };
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(archiveBuf);
  } catch (err) {
    return {
      ok: false,
      filePath: resolvedPath,
      fileSize,
      archiveSha256,
      manifest: null,
      dbIntegrityOk: false,
      dbIntegrityMessages: [],
      foreignKeyViolationsCount: 0,
      verifiedAssetsCount: 0,
      errors: [
        `Invalid ZIP backup archive: ${err instanceof Error ? err.message : String(err)}`,
      ],
    };
  }

  const allEntryNames = Object.keys(zip.files);
  for (const name of allEntryNames) {
    const zipObj = zip.files[name] as JSZip.JSZipObject & {
      unsafeOriginalName?: string;
    };
    const cleanName = name.endsWith("/") ? name.slice(0, -1) : name;
    if (cleanName) {
      try {
        assertSafeRelativeZipPath(cleanName);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }
    if (zipObj.unsafeOriginalName) {
      const cleanUnsafe = zipObj.unsafeOriginalName.endsWith("/")
        ? zipObj.unsafeOriginalName.slice(0, -1)
        : zipObj.unsafeOriginalName;
      if (cleanUnsafe) {
        try {
          assertSafeRelativeZipPath(cleanUnsafe);
        } catch (err) {
          errors.push(err instanceof Error ? err.message : String(err));
        }
      }
    }
  }

  if (errors.length > 0) {
    return {
      ok: false,
      filePath: resolvedPath,
      fileSize,
      archiveSha256,
      manifest: null,
      dbIntegrityOk: false,
      dbIntegrityMessages: [],
      foreignKeyViolationsCount: 0,
      verifiedAssetsCount: 0,
      errors,
    };
  }

  const manifestEntry = zip.file("manifest.json");
  if (!manifestEntry) {
    errors.push("Missing manifest.json inside backup archive.");
    return {
      ok: false,
      filePath: resolvedPath,
      fileSize,
      archiveSha256,
      manifest: null,
      dbIntegrityOk: false,
      dbIntegrityMessages: [],
      foreignKeyViolationsCount: 0,
      verifiedAssetsCount: 0,
      errors,
    };
  }

  let manifest: BackupArchiveManifest | null = null;
  try {
    const rawManifest = JSON.parse(await manifestEntry.async("string")) as unknown;
    const parsed = BackupArchiveManifestSchema.safeParse(rawManifest);
    if (!parsed.success) {
      errors.push("Backup manifest.json failed schema validation.");
    } else {
      manifest = parsed.data;
    }
  } catch (err) {
    errors.push(
      `Corrupted manifest.json: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (!manifest) {
    return {
      ok: false,
      filePath: resolvedPath,
      fileSize,
      archiveSha256,
      manifest: null,
      dbIntegrityOk: false,
      dbIntegrityMessages: [],
      foreignKeyViolationsCount: 0,
      verifiedAssetsCount: 0,
      errors,
    };
  }

  // Verify database binary checksum + SQLite integrity_check
  let dbIntegrityOk = false;
  let dbIntegrityMessages: string[] = [];
  let foreignKeyViolationsCount = 0;

  const dbZipEntry = zip.file("script-studio.sqlite");
  if (!dbZipEntry) {
    errors.push("Missing script-studio.sqlite inside backup archive.");
  } else {
    const dbBuf = await dbZipEntry.async("nodebuffer");
    const actualDbSha = sha256Buffer(dbBuf);
    if (dbBuf.length !== manifest.dbFile.size) {
      errors.push(
        `Database size mismatch: expected ${manifest.dbFile.size}, got ${dbBuf.length}.`
      );
    }
    if (actualDbSha.toLowerCase() !== manifest.dbFile.sha256.toLowerCase()) {
      errors.push("Database SHA-256 checksum mismatch (archive may be corrupted or tampered).");
    }

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-verify-"));
    try {
      const tempDbPath = path.join(tempDir, "verify.sqlite");
      fs.writeFileSync(tempDbPath, dbBuf);
      const sqlite = new Database(tempDbPath, { readonly: true });
      try {
        const migRow = sqlite
          .prepare(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name = '_schema_migrations'"
          )
          .get() as { name?: string } | undefined;
        if (!migRow?.name) {
          errors.push("Backup SQLite file is missing _schema_migrations table.");
        }

        const report = verifyDatabaseIntegrity(sqlite);
        dbIntegrityOk = report.ok;
        dbIntegrityMessages = report.integrityMessages;
        foreignKeyViolationsCount = report.foreignKeyViolations.length;
        if (!report.ok) {
          errors.push(
            `SQLite integrity check failed: ${report.integrityMessages.join("; ")}`
          );
        }
      } finally {
        sqlite.close();
      }
    } catch (err) {
      errors.push(
        `Failed to inspect SQLite database in backup: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }

  // Verify vault.json
  const vaultJsonEntry = zip.file("vault.json");
  if (!vaultJsonEntry) {
    errors.push("Missing vault.json inside backup archive.");
  } else {
    const vaultJsonBuf = await vaultJsonEntry.async("nodebuffer");
    const actualVaultSha = sha256Buffer(vaultJsonBuf);
    if (vaultJsonBuf.length !== manifest.vaultManifestFile.size) {
      errors.push("vault.json size mismatch.");
    }
    if (
      actualVaultSha.toLowerCase() !==
      manifest.vaultManifestFile.sha256.toLowerCase()
    ) {
      errors.push("vault.json SHA-256 checksum mismatch.");
    }
  }

  // Verify assets
  const expectedAssetZipPaths = new Set<string>();
  let verifiedAssetsCount = 0;
  for (const asset of manifest.assets) {
    try {
      assertSafeRelativeZipPath(asset.path);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
      continue;
    }

    const zipEntryPath = `assets/${asset.path}`;
    expectedAssetZipPaths.add(zipEntryPath);
    const zipAsset = zip.file(zipEntryPath);
    if (!zipAsset) {
      errors.push(`Missing asset in archive: ${asset.path}`);
      continue;
    }
    const assetBuf = await zipAsset.async("nodebuffer");
    if (assetBuf.length !== asset.size) {
      errors.push(`Asset size mismatch for "${asset.path}".`);
      continue;
    }
    const actualAssetSha = sha256Buffer(assetBuf);
    if (actualAssetSha.toLowerCase() !== asset.sha256.toLowerCase()) {
      errors.push(`Asset SHA-256 mismatch for "${asset.path}".`);
      continue;
    }
    verifiedAssetsCount += 1;
  }

  // Flag unexpected extra files in archive
  for (const name of allEntryNames) {
    const zipObj = zip.files[name];
    if (zipObj.dir) continue;
    if (
      name === "manifest.json" ||
      name === "script-studio.sqlite" ||
      name === "vault.json"
    ) {
      continue;
    }
    if (name.startsWith("assets/") && expectedAssetZipPaths.has(name)) {
      continue;
    }
    errors.push(`Unexpected unlisted file in backup archive: "${name}"`);
  }

  return {
    ok: errors.length === 0 && dbIntegrityOk,
    filePath: resolvedPath,
    fileSize,
    archiveSha256,
    manifest,
    dbIntegrityOk,
    dbIntegrityMessages,
    foreignKeyViolationsCount,
    verifiedAssetsCount,
    errors,
  };
}

export async function verifyRecordedOrExternalBackup(
  ctx: ActiveVaultContext,
  input: VerifyBackupInput
): Promise<BackupVerifyResultDto> {
  let targetPath: string;
  let record: BackupRecordRow | undefined;

  if (input.backupId) {
    record = getBackupRecordById(ctx.db, ctx.workspaceId, input.backupId);
    if (!record) {
      throw new Error("Backup record not found.");
    }
    targetPath = record.filePath;
  } else if (input.filePath) {
    targetPath = input.filePath;
  } else {
    throw new Error("Either backupId or filePath is required.");
  }

  const result = await verifyBackupArchive(targetPath);

  if (record) {
    if (
      result.archiveSha256 &&
      record.sha256 &&
      result.archiveSha256.toLowerCase() !== record.sha256.toLowerCase()
    ) {
      result.errors.push(
        "Archive SHA-256 does not match the recorded backup checksum."
      );
      result.ok = false;
    }

    const nextStatus: BackupIntegrityStatus = result.ok
      ? "verified"
      : fs.existsSync(targetPath)
        ? "corrupted"
        : "missing";

    updateBackupRecordIntegrity(ctx.db, ctx.workspaceId, record.id, nextStatus);
  }

  return result;
}

export async function restoreVaultFromBackup(
  vaultSvc: VaultService,
  input: RestoreBackupInput
): Promise<RestoreBackupResultDto> {
  const ctx = vaultSvc.requireActiveContext();
  const vaultRoot = ctx.paths.root;
  const vaultPaths = ctx.paths;

  const verifyResult = await verifyRecordedOrExternalBackup(ctx, input);
  if (!verifyResult.ok || !verifyResult.manifest) {
    return {
      ok: false,
      restoredFromPath: verifyResult.filePath,
      preRestoreBackup: null,
      restoredAssetsCount: 0,
      integrityOk: false,
      schemaVersion: ctx.manifest.schemaVersion,
      errors:
        verifyResult.errors.length > 0
          ? verifyResult.errors
          : ["Backup archive failed integrity verification."],
    };
  }

  // Create pre-restore safety snapshot before modifying any live Vault state
  const preRestoreRes = await createVaultBackup(vaultSvc, {
    backupType: "pre_restore",
    notes: `Auto-backup before restoring ${path.basename(verifyResult.filePath)}`,
  });
  const preRestoreBackup = preRestoreRes.backup;

  const swapId = createId();
  const stagingDir = path.join(vaultRoot, `.restore-staging-${swapId}`);
  const rollbackDir = path.join(vaultRoot, `.restore-rollback-${swapId}`);

  try {
    fs.mkdirSync(stagingDir, { recursive: true });
    const stagedAssetsDir = path.join(stagingDir, "assets");
    fs.mkdirSync(stagedAssetsDir, { recursive: true });

    const archiveBuf = fs.readFileSync(verifyResult.filePath);
    const zip = await JSZip.loadAsync(archiveBuf);

    const dbBuf = await zip.file("script-studio.sqlite")!.async("nodebuffer");
    const stagedDbPath = path.join(stagingDir, "script-studio.sqlite");
    fs.writeFileSync(stagedDbPath, dbBuf);

    const vaultJsonBuf = await zip.file("vault.json")!.async("nodebuffer");
    const stagedVaultJsonPath = path.join(stagingDir, "vault.json");
    fs.writeFileSync(stagedVaultJsonPath, vaultJsonBuf);

    for (const asset of verifyResult.manifest.assets) {
      assertSafeRelativeZipPath(asset.path);
      const assetBuf = await zip.file(`assets/${asset.path}`)!.async("nodebuffer");
      const targetAssetPath = path.resolve(stagedAssetsDir, asset.path);
      if (!isStrictSubPath(stagedAssetsDir, targetAssetPath)) {
        throw new Error(`Unsafe staged asset path: "${asset.path}"`);
      }
      fs.mkdirSync(path.dirname(targetAssetPath), { recursive: true });
      fs.writeFileSync(targetAssetPath, assetBuf);
    }

    // Close live DB cleanly (truncates WAL) before filesystem swap
    vaultSvc.closeVault();

    fs.mkdirSync(rollbackDir, { recursive: true });
    const rollbackDbPath = path.join(rollbackDir, "script-studio.sqlite");
    const rollbackVaultJsonPath = path.join(rollbackDir, "vault.json");
    const rollbackAssetsDir = path.join(rollbackDir, "assets");

    let movedDb = false;
    let movedVaultJson = false;
    let movedAssets = false;

    try {
      if (fs.existsSync(vaultPaths.dbFile)) {
        fs.renameSync(vaultPaths.dbFile, rollbackDbPath);
        movedDb = true;
      }
      removeWalSidecarFiles(vaultPaths.dbFile);

      if (fs.existsSync(vaultPaths.manifestFile)) {
        fs.renameSync(vaultPaths.manifestFile, rollbackVaultJsonPath);
        movedVaultJson = true;
      }

      if (fs.existsSync(vaultPaths.assetsDir)) {
        fs.renameSync(vaultPaths.assetsDir, rollbackAssetsDir);
        movedAssets = true;
      }

      fs.renameSync(stagedDbPath, vaultPaths.dbFile);
      fs.renameSync(stagedVaultJsonPath, vaultPaths.manifestFile);
      fs.renameSync(stagedAssetsDir, vaultPaths.assetsDir);

      vaultSvc.openVault(vaultRoot);
      const integrity = vaultSvc.verifyIntegrity();
      if (!integrity.ok) {
        throw new Error(
          `Post-restore verification failed: missing assets=${integrity.missingAttachmentFiles.length}, dbOk=${integrity.sqliteIntegrityOk}`
        );
      }

      const reopenedCtx = vaultSvc.requireActiveContext();
      // Preserve metadata of the just-created pre_restore safety backup inside the restored Vault DB
      if (
        !getBackupRecordById(
          reopenedCtx.db,
          reopenedCtx.workspaceId,
          preRestoreBackup.id
        )
      ) {
        createBackupRecord(reopenedCtx.db, {
          id: preRestoreBackup.id,
          workspaceId: reopenedCtx.workspaceId,
          backupType: "pre_restore",
          filePath: preRestoreBackup.filePath,
          fileName: preRestoreBackup.fileName,
          fileSize: preRestoreBackup.fileSize,
          sha256: preRestoreBackup.sha256,
          integrityStatus: "verified",
          notes: preRestoreBackup.notes,
          createdAt: preRestoreBackup.createdAt,
        });
      }

      logger.info("Backup", "Restored Vault from backup", {
        restoredFromPath: verifyResult.filePath,
        preRestoreBackupId: preRestoreBackup.id,
        restoredAssetsCount: verifyResult.verifiedAssetsCount,
      });

      return {
        ok: true,
        restoredFromPath: verifyResult.filePath,
        preRestoreBackup,
        restoredAssetsCount: verifyResult.verifiedAssetsCount,
        integrityOk: integrity.ok,
        schemaVersion: reopenedCtx.manifest.schemaVersion,
        errors: [],
      };
    } catch (swapErr) {
      // Roll back live Vault files if swap or post-restore check fails
      vaultSvc.closeVault();
      removeWalSidecarFiles(vaultPaths.dbFile);

      if (movedDb) {
        if (fs.existsSync(vaultPaths.dbFile)) fs.rmSync(vaultPaths.dbFile, { force: true });
        if (fs.existsSync(rollbackDbPath)) fs.renameSync(rollbackDbPath, vaultPaths.dbFile);
      }
      if (movedVaultJson) {
        if (fs.existsSync(vaultPaths.manifestFile)) {
          fs.rmSync(vaultPaths.manifestFile, { force: true });
        }
        if (fs.existsSync(rollbackVaultJsonPath)) {
          fs.renameSync(rollbackVaultJsonPath, vaultPaths.manifestFile);
        }
      }
      if (movedAssets) {
        if (fs.existsSync(vaultPaths.assetsDir)) {
          fs.rmSync(vaultPaths.assetsDir, { recursive: true, force: true });
        }
        if (fs.existsSync(rollbackAssetsDir)) {
          fs.renameSync(rollbackAssetsDir, vaultPaths.assetsDir);
        }
      }

      try {
        vaultSvc.openVault(vaultRoot);
      } catch (reopenErr) {
        logger.error("Backup", "Failed to reopen rolled-back Vault", {
          error: reopenErr instanceof Error ? reopenErr.message : String(reopenErr),
        });
      }

      return {
        ok: false,
        restoredFromPath: verifyResult.filePath,
        preRestoreBackup,
        restoredAssetsCount: 0,
        integrityOk: false,
        schemaVersion: ctx.manifest.schemaVersion,
        errors: [
          swapErr instanceof Error ? swapErr.message : String(swapErr),
        ],
      };
    }
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true });
    fs.rmSync(rollbackDir, { recursive: true, force: true });
  }
}

export function deleteVaultBackup(
  ctx: ActiveVaultContext,
  backupId: string
): { deleted: true } {
  const row = getBackupRecordById(ctx.db, ctx.workspaceId, backupId);
  if (!row) {
    throw new Error("Backup record not found.");
  }

  if (
    isStrictSubPath(ctx.paths.backupsDir, row.filePath) &&
    fs.existsSync(row.filePath)
  ) {
    fs.unlinkSync(row.filePath);
  }

  deleteBackupRecord(ctx.db, ctx.workspaceId, backupId);
  return { deleted: true };
}

export function copyBackupArchiveToDestination(
  ctx: ActiveVaultContext,
  backupId: string,
  destinationPath: string
): { destinationPath: string; fileSize: number; sha256: string } {
  const row = getBackupRecordById(ctx.db, ctx.workspaceId, backupId);
  if (!row) {
    throw new Error("Backup record not found.");
  }
  if (!fs.existsSync(row.filePath)) {
    throw new Error("Backup file is missing on disk.");
  }

  const resolvedDest = path.resolve(destinationPath);
  const buf = fs.readFileSync(row.filePath);
  writeBufferAtomically(resolvedDest, buf);
  return {
    destinationPath: resolvedDest,
    fileSize: buf.length,
    sha256: sha256Buffer(buf),
  };
}

export function exportPortableVaultCopy(
  ctx: ActiveVaultContext,
  destinationDir: string
): ExportVaultCopyResultDto {
  const sourceRoot = path.resolve(ctx.paths.root);
  const destRoot = path.resolve(destinationDir);

  if (
    destRoot === sourceRoot ||
    destRoot.startsWith(sourceRoot + path.sep) ||
    sourceRoot.startsWith(destRoot + path.sep)
  ) {
    throw new Error(
      "Destination folder cannot overlap with or be inside the active Vault folder."
    );
  }

  const { paths: destPaths } = ensureVaultLayout(destRoot, {
    name: ctx.manifest.name,
    schemaVersion: ctx.manifest.schemaVersion,
  });

  const tempDbPath = path.join(
    destPaths.root,
    `script-studio.${process.pid}.${Date.now()}.tmp.sqlite`
  );

  try {
    const escaped = tempDbPath.replace(/'/g, "''");
    ctx.sqlite.exec(`VACUUM INTO '${escaped}'`);

    const verifySqlite = new Database(tempDbPath, { readonly: true });
    let integrityOk = false;
    try {
      integrityOk = verifyDatabaseIntegrity(verifySqlite).ok;
    } finally {
      verifySqlite.close();
    }

    if (!integrityOk) {
      throw new Error("Exported SQLite database failed integrity check.");
    }

    removeWalSidecarFiles(destPaths.dbFile);
    if (fs.existsSync(destPaths.dbFile)) {
      fs.rmSync(destPaths.dbFile, { force: true });
    }
    fs.renameSync(tempDbPath, destPaths.dbFile);

    if (fs.existsSync(ctx.paths.manifestFile)) {
      fs.copyFileSync(ctx.paths.manifestFile, destPaths.manifestFile);
    }

    const assetRelPaths = collectFilesRecursively(ctx.paths.assetsDir);
    for (const relPath of assetRelPaths) {
      assertSafeRelativeZipPath(relPath);
      const srcAsset = path.join(ctx.paths.assetsDir, relPath);
      const dstAsset = path.join(destPaths.assetsDir, relPath);
      fs.mkdirSync(path.dirname(dstAsset), { recursive: true });
      fs.copyFileSync(srcAsset, dstAsset);
    }

    const dbStat = fs.statSync(destPaths.dbFile);

    logger.info("Backup", "Exported portable Vault copy", {
      destinationPath: destRoot,
      copiedAssetsCount: assetRelPaths.length,
      dbSizeBytes: dbStat.size,
    });

    return {
      canceled: false,
      destinationPath: destRoot,
      copiedAssetsCount: assetRelPaths.length,
      dbSizeBytes: dbStat.size,
      integrityOk,
    };
  } finally {
    if (fs.existsSync(tempDbPath)) {
      fs.rmSync(tempDbPath, { force: true });
    }
  }
}

export async function maybeRunAutoBackup(
  vaultSvc: VaultService,
  config: Pick<
    AppConfigResponse,
    "autoBackupEnabled" | "autoBackupIntervalHours" | "maxAutoBackups"
  >
): Promise<CreateBackupResultDto | null> {
  if (!config.autoBackupEnabled) return null;
  const ctx = vaultSvc.getActiveContext();
  if (!ctx) return null;

  const existingAuto = listBackupRecordsByType(ctx.db, ctx.workspaceId, "auto");
  if (existingAuto.length > 0) {
    const newestCreatedAt = Date.parse(existingAuto[0].createdAt);
    const intervalMs = config.autoBackupIntervalHours * 3600 * 1000;
    if (
      Number.isFinite(newestCreatedAt) &&
      Date.now() - newestCreatedAt < intervalMs
    ) {
      return null;
    }
  }

  return createVaultBackup(vaultSvc, {
    backupType: "auto",
    notes: "Scheduled automatic backup",
    maxAutoBackups: config.maxAutoBackups,
  });
}

export function sha256FileForTest(filePath: string): string {
  return sha256File(filePath);
}
