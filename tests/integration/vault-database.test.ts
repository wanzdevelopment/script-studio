import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runInTransaction } from "@main/database/transaction";
import {
  deleteAssetFile,
  readAssetFile,
  resolveSafeAssetPath,
  saveAssetFile,
} from "@main/filesystem/asset-storage";
import {
  clearRecoverySnapshot,
  listRecoverySnapshots,
  readRecoverySnapshot,
  writeRecoverySnapshot,
} from "@main/filesystem/recovery-journal";
import { importLegacyPrismaDatabase } from "@main/services/legacy-importer.service";
import { VaultService } from "@main/services/vault.service";

vi.mock("electron", () => ({
  app: {
    isPackaged: false,
    getPath: () => "/tmp/script-studio-integration-test",
    getAppPath: () => process.cwd(),
  },
}));

describe("Phase 3 Integration: SQLite Vault, Assets, Recovery & Legacy Import", () => {
  const tempDirs: string[] = [];
  const activeServices: VaultService[] = [];

  function makeTempDir(prefix = "ss-vault-test-"): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    while (activeServices.length > 0) {
      activeServices.pop()!.closeVault();
    }
    while (tempDirs.length > 0) {
      fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  it("initializes 31 SQLite tables with WAL, foreign keys, and idempotent migrations", () => {
    const vaultRoot = makeTempDir();
    const service = new VaultService();
    activeServices.push(service);

    const status = service.openVault(vaultRoot, {
      migrationsDir: path.resolve(process.cwd(), "resources/migrations"),
    });

    expect(status.isOpen).toBe(true);
    expect(status.schemaVersion).toBe(1);
    expect(status.workspaceId).toBeTruthy();

    const ctx = service.requireActiveContext();
    const journalMode = ctx.sqlite.pragma("journal_mode", { simple: true });
    const fkEnabled = ctx.sqlite.pragma("foreign_keys", { simple: true });
    expect(String(journalMode).toLowerCase()).toBe("wal");
    expect(fkEnabled).toBe(1);

    const tables = ctx.sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != '_schema_migrations' ORDER BY name"
      )
      .all() as Array<{ name: string }>;

    expect(tables.length).toBe(31);
    expect(tables.map((t) => t.name)).toContain("story_arcs");
    expect(tables.map((t) => t.name)).toContain("continuity_entries");
    expect(tables.map((t) => t.name)).toContain("backup_records");

    // Re-opening vault must be idempotent
    service.closeVault();
    const reopened = service.openVault(vaultRoot, {
      migrationsDir: path.resolve(process.cwd(), "resources/migrations"),
    });
    expect(reopened.schemaVersion).toBe(1);
    expect(reopened.vaultId).toBe(status.vaultId);
  });

  it("enforces transaction rollback and foreign key constraints", () => {
    const vaultRoot = makeTempDir();
    const service = new VaultService();
    activeServices.push(service);

    service.openVault(vaultRoot, {
      migrationsDir: path.resolve(process.cwd(), "resources/migrations"),
    });
    const ctx = service.requireActiveContext();

    expect(() =>
      runInTransaction(ctx.sqlite, () => {
        ctx.sqlite
          .prepare(
            "INSERT INTO projects (id, workspace_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
          )
          .run("proj-tx-1", ctx.workspaceId, "Rollback Test", "2026-12-16T00:00:00.000Z", "2026-12-16T00:00:00.000Z");
        throw new Error("Simulated mid-transaction failure");
      })
    ).toThrow("Simulated mid-transaction failure");

    const found = ctx.sqlite
      .prepare("SELECT id FROM projects WHERE id = ?")
      .get("proj-tx-1");
    expect(found).toBeUndefined();

    // Foreign key violation test
    expect(() =>
      ctx.sqlite
        .prepare(
          "INSERT INTO projects (id, workspace_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
        )
        .run("proj-bad-fk", "nonexistent-workspace", "Bad FK", "2026-12-16T00:00:00.000Z", "2026-12-16T00:00:00.000Z")
    ).toThrow();
  });

  it("manages vault assets safely and blocks path traversal attacks", async () => {
    const vaultRoot = makeTempDir();
    const assetsDir = path.join(vaultRoot, "assets");

    const sampleBuffer = Buffer.from("fake-png-content-for-test", "utf-8");
    const saved = await saveAssetFile(assetsDir, {
      workspaceId: "ws_123",
      mimeType: "image/png",
      buffer: sampleBuffer,
    });

    expect(saved.fileSize).toBe(sampleBuffer.byteLength);
    expect(saved.sha256).toHaveLength(64);
    expect(saved.storagePath).toMatch(/^ws_123\/.+\.png$/);

    const readBack = await readAssetFile(assetsDir, saved.storagePath);
    expect(readBack.equals(sampleBuffer)).toBe(true);

    await deleteAssetFile(assetsDir, saved.storagePath);
    await expect(readAssetFile(assetsDir, saved.storagePath)).rejects.toThrow();

    // Path traversal checks
    expect(() => resolveSafeAssetPath(assetsDir, "../vault.json")).toThrow();
    expect(() => resolveSafeAssetPath(assetsDir, "/etc/passwd")).toThrow();
    expect(() => resolveSafeAssetPath(assetsDir, "ws_123/\0bad.png")).toThrow();

    await expect(
      saveAssetFile(assetsDir, {
        workspaceId: "ws_123",
        mimeType: "application/x-msdownload",
        buffer: sampleBuffer,
      })
    ).rejects.toThrow("UNSUPPORTED_FILE_TYPE");
  });

  it("writes, reads, lists, and clears crash recovery snapshots atomically", () => {
    const vaultRoot = makeTempDir();
    const recoveryDir = path.join(vaultRoot, "recovery");

    writeRecoverySnapshot(recoveryDir, {
      entityType: "screenplay",
      entityId: "sp_001",
      title: "Kịch bản Tập 1",
      baseUpdatedAt: "2026-12-16T10:00:00.000Z",
      savedAt: "2026-12-16T10:01:00.000Z",
      payload: [{ id: "el1", type: "scene_heading", content: "NỘI. PHÒNG - ĐÊM" }],
    });

    const loaded = readRecoverySnapshot(recoveryDir, "screenplay", "sp_001");
    expect(loaded?.title).toBe("Kịch bản Tập 1");

    const list = listRecoverySnapshots(recoveryDir);
    expect(list).toHaveLength(1);

    clearRecoverySnapshot(recoveryDir, "screenplay", "sp_001");
    expect(readRecoverySnapshot(recoveryDir, "screenplay", "sp_001")).toBeNull();
  });

  it("imports real legacy prisma/dev.db cleanly, normalizes ISO timestamps, and is idempotent", () => {
    const legacyDbPath = path.resolve(process.cwd(), "prisma", "dev.db");
    if (!fs.existsSync(legacyDbPath)) {
      return;
    }

    const vaultRoot = makeTempDir();
    const service = new VaultService();
    activeServices.push(service);

    service.openVault(vaultRoot, {
      migrationsDir: path.resolve(process.cwd(), "resources/migrations"),
    });
    const ctx = service.requireActiveContext();

    const firstReport = importLegacyPrismaDatabase(ctx, { legacyDbPath });
    expect(firstReport.integrityOk).toBe(true);
    expect(firstReport.importedCounts.projects).toBe(4);
    expect(firstReport.importedCounts.screenplays).toBe(4);
    expect(firstReport.importedCounts.scenes).toBe(1);
    expect(firstReport.importedCounts.scriptElements).toBe(1);

    // Check ISO timestamp normalization
    const sampleProj = ctx.sqlite
      .prepare("SELECT created_at, updated_at FROM projects LIMIT 1")
      .get() as { created_at: string; updated_at: string };
    expect(sampleProj.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T.+Z$/);
    expect(sampleProj.updated_at).toMatch(/^\d{4}-\d{2}-\d{2}T.+Z$/);

    // Second import pass must ignore existing IDs cleanly
    const secondReport = importLegacyPrismaDatabase(ctx, { legacyDbPath });
    expect(secondReport.totalImported).toBe(0);
    expect(secondReport.integrityOk).toBe(true);

    service.refreshPrimaryWorkspace();
    const integrity = service.verifyIntegrity();
    expect(integrity.ok).toBe(true);
    expect(integrity.foreignKeyViolationsCount).toBe(0);
  });
});
