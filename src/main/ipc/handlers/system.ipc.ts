import os from "node:os";
import Database from "better-sqlite3";
import { app, ipcMain } from "electron";
import { BRAND_CONFIG } from "@shared/config/brand";
import { ALLOWED_IPC_CHANNELS, IPC_CHANNELS } from "@shared/constants/ipc-channels";
import {
  EmptyInputSchema,
  PingInputSchema,
  type PingResponse,
  type SecurityStatusResponse,
  type SystemInfoResponse,
} from "@shared/contracts/system.contract";
import { listBundledFonts } from "@main/filesystem/font-resolver";
import { registerValidatedHandler } from "@main/ipc/handler-factory";
import { MAIN_WINDOW_SECURITY_FLAGS } from "@main/window/window-manager";

function probeNativeSqlite(): {
  ready: boolean;
  version: string | null;
  error: string | null;
} {
  let db: Database.Database | null = null;
  try {
    db = new Database(":memory:");
    const row = db.prepare("SELECT sqlite_version() AS version").get() as
      | { version?: string }
      | undefined;
    return {
      ready: true,
      version: row?.version ?? null,
      error: null,
    };
  } catch (err) {
    return {
      ready: false,
      version: null,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    db?.close();
  }
}

export function registerSystemIpcHandlers(): void {
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SYSTEM_PING,
    PingInputSchema,
    (input): PingResponse => {
      const mainTimestamp = Date.now();
      return {
        pong: true,
        mainTimestamp,
        roundTripHintMs:
          typeof input?.clientSentAt === "number"
            ? Math.max(0, mainTimestamp - input.clientSentAt)
            : null,
      };
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SYSTEM_GET_INFO,
    EmptyInputSchema,
    (): SystemInfoResponse => {
      const sqliteProbe = probeNativeSqlite();
      const fonts = listBundledFonts();

      return {
        productName: BRAND_CONFIG.productName,
        appVersion: app.isPackaged ? app.getVersion() : BRAND_CONFIG.version,
        platform: process.platform,
        arch: os.arch(),
        electronVersion: process.versions.electron,
        chromeVersion: process.versions.chrome,
        nodeVersion: process.versions.node,
        sqliteNativeReady: sqliteProbe.ready,
        sqliteVersion: sqliteProbe.version,
        sqliteError: sqliteProbe.error,
        bundledFontsDir: fonts.dir,
        bundledFonts: fonts.files,
        isPackaged: app.isPackaged,
      };
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SYSTEM_GET_SECURITY_STATUS,
    EmptyInputSchema,
    (): SecurityStatusResponse => ({
      ...MAIN_WINDOW_SECURITY_FLAGS,
      cspEnforced: true,
      allowedChannelCount: ALLOWED_IPC_CHANNELS.size,
    })
  );
}
