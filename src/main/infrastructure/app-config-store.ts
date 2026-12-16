import fs from "node:fs";
import path from "node:path";
import { app } from "electron";
import { BRAND_CONFIG } from "@shared/config/brand";
import {
  WindowBoundsSchema,
  type AppConfigResponse,
  type UpdateAppPreferencesInput,
  type WindowBounds,
} from "@shared/contracts/app-config.contract";
import { UI_LOCALES, UI_THEMES } from "@shared/domain/enums";

interface StoredAppConfig {
  uiLanguage: (typeof UI_LOCALES)[number];
  theme: (typeof UI_THEMES)[number];
  sidebarCollapsed: boolean;
  activeVaultPath: string | null;
  recentVaultPaths: string[];
  windowBounds?: WindowBounds;
  autoBackupEnabled: boolean;
  autoBackupIntervalHours: number;
  maxAutoBackups: number;
}

const MAX_RECENT_VAULTS = 8;

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== "number" || !Number.isFinite(val)) return fallback;
  const rounded = Math.round(val);
  if (rounded < min) return min;
  if (rounded > max) return max;
  return rounded;
}

function isValidLocale(val: unknown): val is (typeof UI_LOCALES)[number] {
  return typeof val === "string" && (UI_LOCALES as readonly string[]).includes(val);
}

function isValidTheme(val: unknown): val is (typeof UI_THEMES)[number] {
  return typeof val === "string" && (UI_THEMES as readonly string[]).includes(val);
}

export class AppConfigStore {
  private readonly configFilePath: string;
  private readonly defaultVaultPath: string;
  private cached: StoredAppConfig | null = null;

  constructor(configDir: string, defaultVaultPath: string) {
    fs.mkdirSync(configDir, { recursive: true });
    this.configFilePath = path.join(configDir, "app-config.json");
    this.defaultVaultPath = path.resolve(defaultVaultPath);
  }

  private defaultStoredConfig(): StoredAppConfig {
    return {
      uiLanguage: BRAND_CONFIG.defaultLocale,
      theme: "light",
      sidebarCollapsed: false,
      activeVaultPath: null,
      recentVaultPaths: [],
      autoBackupEnabled: true,
      autoBackupIntervalHours: 24,
      maxAutoBackups: 10,
    };
  }

  private readFromDisk(): StoredAppConfig {
    const defaults = this.defaultStoredConfig();
    if (!fs.existsSync(this.configFilePath)) {
      return defaults;
    }

    try {
      const raw = fs.readFileSync(this.configFilePath, "utf-8");
      const parsed = JSON.parse(raw) as Partial<StoredAppConfig>;

      const recent = Array.isArray(parsed.recentVaultPaths)
        ? parsed.recentVaultPaths
            .filter((p): p is string => typeof p === "string" && p.trim().length > 0)
            .map((p) => path.resolve(p))
        : [];
      const uniqueRecent = Array.from(new Set(recent)).slice(0, MAX_RECENT_VAULTS);

      const activeVaultPath =
        typeof parsed.activeVaultPath === "string" && parsed.activeVaultPath.trim()
          ? path.resolve(parsed.activeVaultPath)
          : null;

      const parsedBounds = parsed.windowBounds
        ? WindowBoundsSchema.safeParse(parsed.windowBounds)
        : null;

      return {
        uiLanguage: isValidLocale(parsed.uiLanguage)
          ? parsed.uiLanguage
          : defaults.uiLanguage,
        theme: isValidTheme(parsed.theme) ? parsed.theme : defaults.theme,
        sidebarCollapsed:
          typeof parsed.sidebarCollapsed === "boolean"
            ? parsed.sidebarCollapsed
            : defaults.sidebarCollapsed,
        activeVaultPath,
        recentVaultPaths: uniqueRecent,
        windowBounds: parsedBounds?.success ? parsedBounds.data : undefined,
        autoBackupEnabled:
          typeof parsed.autoBackupEnabled === "boolean"
            ? parsed.autoBackupEnabled
            : defaults.autoBackupEnabled,
        autoBackupIntervalHours: clampInt(
          parsed.autoBackupIntervalHours,
          defaults.autoBackupIntervalHours,
          1,
          168
        ),
        maxAutoBackups: clampInt(
          parsed.maxAutoBackups,
          defaults.maxAutoBackups,
          1,
          100
        ),
      };
    } catch {
      return defaults;
    }
  }

  private writeAtomic(data: StoredAppConfig): void {
    fs.mkdirSync(path.dirname(this.configFilePath), { recursive: true });
    const tmpPath = `${this.configFilePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf-8");
    fs.renameSync(tmpPath, this.configFilePath);
    this.cached = data;
  }

  private ensureLoaded(): StoredAppConfig {
    if (!this.cached) {
      this.cached = this.readFromDisk();
    }
    return this.cached;
  }

  getConfig(): AppConfigResponse {
    const stored = this.ensureLoaded();
    return {
      uiLanguage: stored.uiLanguage,
      theme: stored.theme,
      sidebarCollapsed: stored.sidebarCollapsed,
      activeVaultPath: stored.activeVaultPath,
      recentVaultPaths: [...stored.recentVaultPaths],
      defaultVaultPath: this.defaultVaultPath,
      windowBounds: stored.windowBounds ? { ...stored.windowBounds } : undefined,
      autoBackupEnabled: stored.autoBackupEnabled,
      autoBackupIntervalHours: stored.autoBackupIntervalHours,
      maxAutoBackups: stored.maxAutoBackups,
    };
  }

  updatePreferences(patch: UpdateAppPreferencesInput): AppConfigResponse {
    const current = this.ensureLoaded();
    const next: StoredAppConfig = {
      ...current,
      uiLanguage: patch.uiLanguage ?? current.uiLanguage,
      theme: patch.theme ?? current.theme,
      sidebarCollapsed: patch.sidebarCollapsed ?? current.sidebarCollapsed,
      autoBackupEnabled: patch.autoBackupEnabled ?? current.autoBackupEnabled,
      autoBackupIntervalHours:
        patch.autoBackupIntervalHours !== undefined
          ? clampInt(patch.autoBackupIntervalHours, current.autoBackupIntervalHours, 1, 168)
          : current.autoBackupIntervalHours,
      maxAutoBackups:
        patch.maxAutoBackups !== undefined
          ? clampInt(patch.maxAutoBackups, current.maxAutoBackups, 1, 100)
          : current.maxAutoBackups,
    };
    this.writeAtomic(next);
    return this.getConfig();
  }

  setActiveVault(vaultPath: string): AppConfigResponse {
    const resolved = path.resolve(vaultPath);
    fs.mkdirSync(resolved, { recursive: true });

    const current = this.ensureLoaded();
    const nextRecent = [
      resolved,
      ...current.recentVaultPaths.filter((p) => p !== resolved),
    ].slice(0, MAX_RECENT_VAULTS);

    const next: StoredAppConfig = {
      ...current,
      activeVaultPath: resolved,
      recentVaultPaths: nextRecent,
    };
    this.writeAtomic(next);
    return this.getConfig();
  }

  saveWindowBounds(bounds: WindowBounds): void {
    const parsed = WindowBoundsSchema.safeParse(bounds);
    if (!parsed.success) return;
    const current = this.ensureLoaded();
    this.writeAtomic({
      ...current,
      windowBounds: parsed.data,
    });
  }
}

let singletonStore: AppConfigStore | null = null;

export function getAppConfigStore(): AppConfigStore {
  if (!singletonStore) {
    const userDataDir = app.getPath("userData");
    const defaultVaultDir = path.join(app.getPath("documents"), BRAND_CONFIG.productName);
    singletonStore = new AppConfigStore(userDataDir, defaultVaultDir);
  }
  return singletonStore;
}
