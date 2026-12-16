import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearRecoverySnapshot,
  writeRecoverySnapshot,
} from "@main/filesystem/recovery-journal";
import {
  createVaultBackup,
  deleteVaultBackup,
  exportPortableVaultCopy,
  listVaultBackups,
  maybeRunAutoBackup,
  restoreVaultFromBackup,
  verifyBackupArchive,
  verifyRecordedOrExternalBackup,
} from "@main/services/backup.service";
import { uploadAttachment } from "@main/services/document.service";
import {
  createProject,
  deleteProject,
  listProjects,
} from "@main/services/project.service";
import { VaultService } from "@main/services/vault.service";

vi.mock("electron", () => ({
  app: {
    isPackaged: false,
    getPath: () => "/tmp/script-studio-phase9-test",
    getAppPath: () => process.cwd(),
  },
  BrowserWindow: {
    getFocusedWindow: () => null,
    getAllWindows: () => [],
  },
  dialog: {
    showSaveDialog: vi.fn(),
    showOpenDialog: vi.fn(),
  },
}));

describe("Phase 9 Integration: SQLite Hot Backup, Verification, Restore & Rotation", () => {
  const tempDirs: string[] = [];
  const activeServices: VaultService[] = [];

  function openTempVault(prefix = "ss-phase9-"): {
    service: VaultService;
    vaultDir: string;
  } {
    const vaultDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempDirs.push(vaultDir);
    const service = new VaultService();
    activeServices.push(service);
    service.openVault(vaultDir, {
      migrationsDir: path.resolve(process.cwd(), "resources/migrations"),
    });
    return { service, vaultDir };
  }

  afterEach(() => {
    while (activeServices.length > 0) {
      activeServices.pop()!.closeVault();
    }
    while (tempDirs.length > 0) {
      fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  it("creates verified .ssbackup.zip with SQLite DB, assets, and SHA-256 manifest, and detects tampering", async () => {
    const { service } = openTempVault();
    const ctx = service.requireActiveContext();

    const project = createProject(ctx, {
      title: "Hồ Sơ Sao Lưu",
      projectType: "feature_film",
      scriptFormat: "vietnamese_custom",
      logline: "Dự án kiểm định backup.",
    });

    const samplePng = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
    const att = await uploadAttachment(ctx, {
      projectId: project.id,
      fileName: "storyboard-ref.png",
      mimeType: "image/png",
      base64Data: samplePng.toString("base64"),
    });

    const created = await createVaultBackup(service, {
      backupType: "manual",
      notes: "Milestone 1 backup",
    });

    expect(created.backup.backupType).toBe("manual");
    expect(created.backup.integrityStatus).toBe("verified");
    expect(created.backup.existsOnDisk).toBe(true);
    expect(fs.existsSync(created.backup.filePath)).toBe(true);

    const verifyOk = await verifyRecordedOrExternalBackup(ctx, {
      backupId: created.backup.id,
    });
    expect(verifyOk.ok).toBe(true);
    expect(verifyOk.dbIntegrityOk).toBe(true);
    expect(verifyOk.foreignKeyViolationsCount).toBe(0);
    expect(verifyOk.verifiedAssetsCount).toBe(1);
    expect(verifyOk.manifest?.counts.projects).toBe(1);

    // Tamper 1 byte of the asset inside a copied archive -> must fail checksum check
    const tamperedDir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-tamper-"));
    tempDirs.push(tamperedDir);
    const tamperedZipPath = path.join(tamperedDir, "tampered.ssbackup.zip");
    const zip = await JSZip.loadAsync(fs.readFileSync(created.backup.filePath));
    zip.file(`assets/${att.storagePath}`, Buffer.from("CORRUPTED_BYTES"));
    fs.writeFileSync(
      tamperedZipPath,
      await zip.generateAsync({ type: "nodebuffer" })
    );

    const verifyTampered = await verifyBackupArchive(tamperedZipPath);
    expect(verifyTampered.ok).toBe(false);
    expect(
      verifyTampered.errors.some((e) => e.toLowerCase().includes("checksum") || e.toLowerCase().includes("sha-256") || e.toLowerCase().includes("mismatch"))
    ).toBe(true);

    // Path traversal zip entry must also be rejected
    const evilZipPath = path.join(tamperedDir, "evil.ssbackup.zip");
    const evilZip = await JSZip.loadAsync(fs.readFileSync(created.backup.filePath));
    evilZip.file("../escape.txt", Buffer.from("evil"));
    fs.writeFileSync(
      evilZipPath,
      await evilZip.generateAsync({ type: "nodebuffer" })
    );
    const verifyEvil = await verifyBackupArchive(evilZipPath);
    expect(verifyEvil.ok).toBe(false);
    expect(verifyEvil.errors.some((e) => e.includes("traversal"))).toBe(true);

    // Attempt to restore tampered backup must refuse & leave Vault intact
    const refusedRestore = await restoreVaultFromBackup(service, {
      filePath: tamperedZipPath,
    });
    expect(refusedRestore.ok).toBe(false);
    expect(listProjects(service.requireActiveContext(), {})).toHaveLength(1);
  });

  it("restores Vault safely with pre_restore snapshot and full asset + SQLite recovery", async () => {
    const { service } = openTempVault();
    const ctx = service.requireActiveContext();

    const originalProj = createProject(ctx, {
      title: "Bản Gốc Trước Khôi Phục",
      projectType: "feature_film",
      scriptFormat: "international",
    });

    const attBuf = Buffer.from("VAULT_ASSET_CONTENT_v1", "utf-8");
    const att = await uploadAttachment(ctx, {
      projectId: originalProj.id,
      fileName: "ref.txt",
      mimeType: "text/plain",
      base64Data: attBuf.toString("base64"),
    });

    const snap = await createVaultBackup(service, {
      backupType: "manual",
      notes: "Clean restore point",
    });

    // Mutate Vault after backup: delete original project, create another project, delete asset file
    deleteProject(ctx, originalProj.id, true);
    createProject(ctx, {
      title: "Dự Án Mới Cần Hoàn Tác",
      projectType: "short_film",
      scriptFormat: "international",
    });
    const assetDiskPath = path.join(ctx.paths.assetsDir, att.storagePath);
    fs.rmSync(assetDiskPath, { force: true });

    expect(
      listProjects(ctx, {}).map((p) => p.title)
    ).toEqual(["Dự Án Mới Cần Hoàn Tác"]);
    expect(fs.existsSync(assetDiskPath)).toBe(false);

    // Perform full restore
    const restoreRes = await restoreVaultFromBackup(service, {
      backupId: snap.backup.id,
    });

    expect(restoreRes.ok).toBe(true);
    expect(restoreRes.integrityOk).toBe(true);
    expect(restoreRes.restoredAssetsCount).toBe(1);
    expect(restoreRes.preRestoreBackup).not.toBeNull();
    expect(restoreRes.preRestoreBackup?.backupType).toBe("pre_restore");

    const restoredCtx = service.requireActiveContext();
    const restoredProjects = listProjects(restoredCtx, {});
    expect(restoredProjects.map((p) => p.title)).toEqual([
      "Bản Gốc Trước Khôi Phục",
    ]);
    expect(fs.existsSync(assetDiskPath)).toBe(true);
    expect(fs.readFileSync(assetDiskPath).toString("utf-8")).toBe(
      "VAULT_ASSET_CONTENT_v1"
    );
    expect(service.verifyIntegrity().ok).toBe(true);

    // Check pre_restore safety backup appears in restored Vault backup history
    const history = listVaultBackups(restoredCtx);
    expect(history.some((b) => b.id === restoreRes.preRestoreBackup!.id)).toBe(
      true
    );
  });

  it("rotates old auto backups while preserving manual backups, and supports delete", async () => {
    const { service } = openTempVault();
    const ctx = service.requireActiveContext();

    createProject(ctx, {
      title: "Rotation Test",
      projectType: "short_film",
      scriptFormat: "international",
    });

    const manual = await createVaultBackup(service, {
      backupType: "manual",
      notes: "Keep forever",
    });

    const autoIds: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      const autoRes = await createVaultBackup(service, {
        backupType: "auto",
        notes: `Auto #${i + 1}`,
        maxAutoBackups: 2,
      });
      autoIds.push(autoRes.backup.id);
    }

    const remaining = listVaultBackups(ctx);
    const remainingAutos = remaining.filter((b) => b.backupType === "auto");
    const remainingManuals = remaining.filter((b) => b.backupType === "manual");

    expect(remainingAutos).toHaveLength(2);
    expect(remainingAutos.map((b) => b.id)).toEqual([autoIds[3], autoIds[2]]);
    expect(remainingManuals).toHaveLength(1);
    expect(remainingManuals[0].id).toBe(manual.backup.id);

    // maybeRunAutoBackup respects interval (skips when recent auto backup exists)
    const skipped = await maybeRunAutoBackup(service, {
      autoBackupEnabled: true,
      autoBackupIntervalHours: 24,
      maxAutoBackups: 2,
    });
    expect(skipped).toBeNull();

    // Explicit delete removes both DB record and disk archive
    deleteVaultBackup(ctx, manual.backup.id);
    expect(fs.existsSync(manual.backup.filePath)).toBe(false);
    expect(
      listVaultBackups(ctx).some((b) => b.id === manual.backup.id)
    ).toBe(false);
  });

  it("exports a portable Vault copy and manages crash recovery snapshots", async () => {
    const { service, vaultDir } = openTempVault();
    const ctx = service.requireActiveContext();

    const proj = createProject(ctx, {
      title: "Vault Di Động",
      projectType: "feature_film",
      scriptFormat: "vietnamese_custom",
    });
    await uploadAttachment(ctx, {
      projectId: proj.id,
      fileName: "poster.txt",
      mimeType: "text/plain",
      base64Data: Buffer.from("POSTER_BYTES").toString("base64"),
    });

    // Reject exporting into a subdirectory of the active Vault
    expect(() =>
      exportPortableVaultCopy(ctx, path.join(vaultDir, "nested-copy"))
    ).toThrow(/overlap|inside/i);

    const destDir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-portable-copy-"));
    tempDirs.push(destDir);

    const exported = exportPortableVaultCopy(ctx, destDir);
    expect(exported.integrityOk).toBe(true);
    expect(exported.copiedAssetsCount).toBe(1);
    expect(exported.dbSizeBytes).toBeGreaterThan(0);

    // Open exported Vault copy with an independent VaultService to prove portability
    const copyService = new VaultService();
    activeServices.push(copyService);
    const status = copyService.openVault(destDir, {
      migrationsDir: path.resolve(process.cwd(), "resources/migrations"),
    });
    expect(status.isOpen).toBe(true);
    expect(status.counts.projects).toBe(1);
    expect(copyService.verifyIntegrity().ok).toBe(true);

    // Crash recovery journal write -> list -> dismiss
    writeRecoverySnapshot(ctx.paths.recoveryDir, {
      entityType: "screenplay",
      entityId: "scr-recovery-1",
      title: "Tập 1 nháp",
      baseUpdatedAt: new Date().toISOString(),
      savedAt: new Date().toISOString(),
      payload: { elements: [] },
    });
    expect(service.listRecovery()).toHaveLength(1);
    clearRecoverySnapshot(ctx.paths.recoveryDir, "screenplay", "scr-recovery-1");
    expect(service.listRecovery()).toHaveLength(0);
  });
});
