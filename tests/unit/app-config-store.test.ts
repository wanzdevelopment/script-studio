import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppConfigStore } from "@main/infrastructure/app-config-store";

vi.mock("electron", () => ({
  app: {
    getPath: () => "/tmp/script-studio-unused",
  },
}));

describe("AppConfigStore Persistence", () => {
  const tempDirs: string[] = [];

  function makeTempRoot(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ss-config-test-"));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("returns sensible defaults and persists preference updates across instances", () => {
    const root = makeTempRoot();
    const configDir = path.join(root, "userData");
    const defaultVault = path.join(root, "Documents", "Script Studio");

    const store1 = new AppConfigStore(configDir, defaultVault);
    const initial = store1.getConfig();
    expect(initial.uiLanguage).toBe("vi");
    expect(initial.theme).toBe("light");
    expect(initial.sidebarCollapsed).toBe(false);
    expect(initial.activeVaultPath).toBeNull();
    expect(initial.defaultVaultPath).toBe(path.resolve(defaultVault));

    store1.updatePreferences({
      uiLanguage: "en",
      theme: "dark",
      sidebarCollapsed: true,
    });

    const store2 = new AppConfigStore(configDir, defaultVault);
    const reloaded = store2.getConfig();
    expect(reloaded.uiLanguage).toBe("en");
    expect(reloaded.theme).toBe("dark");
    expect(reloaded.sidebarCollapsed).toBe(true);
  });

  it("creates vault directory, updates recent vaults without duplicates, and persists window bounds", () => {
    const root = makeTempRoot();
    const configDir = path.join(root, "userData");
    const defaultVault = path.join(root, "DefaultVault");
    const vaultA = path.join(root, "VaultA");
    const vaultB = path.join(root, "VaultB");

    const store = new AppConfigStore(configDir, defaultVault);
    store.setActiveVault(vaultA);
    expect(fs.existsSync(vaultA)).toBe(true);

    store.setActiveVault(vaultB);
    store.setActiveVault(vaultA);

    store.saveWindowBounds({
      width: 1440,
      height: 900,
      x: 100,
      y: 80,
      isMaximized: false,
    });

    const reloaded = new AppConfigStore(configDir, defaultVault).getConfig();
    expect(reloaded.activeVaultPath).toBe(path.resolve(vaultA));
    expect(reloaded.recentVaultPaths).toEqual([
      path.resolve(vaultA),
      path.resolve(vaultB),
    ]);
    expect(reloaded.windowBounds).toEqual({
      width: 1440,
      height: 900,
      x: 100,
      y: 80,
      isMaximized: false,
    });
  });

  it("provides default auto-backup preferences and persists updates", () => {
    const root = makeTempRoot();
    const configDir = path.join(root, "userData");
    const defaultVault = path.join(root, "DefaultVault");

    const store1 = new AppConfigStore(configDir, defaultVault);
    const initial = store1.getConfig();
    expect(initial.autoBackupEnabled).toBe(true);
    expect(initial.autoBackupIntervalHours).toBe(24);
    expect(initial.maxAutoBackups).toBe(10);

    store1.updatePreferences({
      autoBackupEnabled: false,
      autoBackupIntervalHours: 12,
      maxAutoBackups: 5,
    });

    const reloaded = new AppConfigStore(configDir, defaultVault).getConfig();
    expect(reloaded.autoBackupEnabled).toBe(false);
    expect(reloaded.autoBackupIntervalHours).toBe(12);
    expect(reloaded.maxAutoBackups).toBe(5);
  });
});
