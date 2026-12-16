import { app, BrowserWindow } from "electron";
import { runElectronE2eSuite } from "@main/e2e/e2e-runner";
import {
  installAssetProtocolHandler,
  registerAssetProtocolScheme,
} from "@main/filesystem/asset-protocol";
import { getAppConfigStore } from "@main/infrastructure/app-config-store";
import { logger } from "@main/infrastructure/logger";
import { registerAllIpcHandlers } from "@main/ipc/register-all";
import { maybeRunAutoBackup } from "@main/services/backup.service";
import { vaultService } from "@main/services/vault.service";
import { installApplicationMenu } from "@main/window/menu-manager";
import { createMainWindow } from "@main/window/window-manager";

// Must be called synchronously before app.whenReady()
registerAssetProtocolScheme();

const isSmokeTest = process.argv.includes("--smoke-test");
const isE2eTest = process.argv.includes("--e2e-test");

async function runSmokeTest(): Promise<void> {
  registerAllIpcHandlers();
  const win = createMainWindow({ show: false, persistBounds: false });

  const timeout = setTimeout(() => {
    console.error("[SmokeTest] Timed out waiting for window to load.");
    app.exit(1);
  }, 15000);

  win.webContents.once("did-finish-load", async () => {
    clearTimeout(timeout);
    try {
      const report = await win.webContents.executeJavaScript(`
        (async () => {
          const waitForRender = () =>
            new Promise((resolve) => {
              const start = Date.now();
              const check = () => {
                const text = document.getElementById("root")?.innerText ?? "";
                if (text.includes("Script Studio") || Date.now() - start > 3000) {
                  resolve(text);
                } else {
                  setTimeout(check, 50);
                }
              };
              check();
            });

          const nodeIntegrationDisabled = typeof window.require === "undefined";
          const processHidden = typeof window.process === "undefined";
          const bridgeExists = typeof window.scriptStudio === "object" && window.scriptStudio !== null;
          const pingRes = bridgeExists ? await window.scriptStudio.system.ping({ clientSentAt: Date.now() }) : null;
          const infoRes = bridgeExists ? await window.scriptStudio.system.getInfo() : null;
          const secRes = bridgeExists ? await window.scriptStudio.system.getSecurityStatus() : null;
          const configRes = bridgeExists ? await window.scriptStudio.app.getConfig() : null;
          const vaultStatusRes = bridgeExists ? await window.scriptStudio.vault.getStatus() : null;
          const hasMenuListener = bridgeExists && typeof window.scriptStudio.app.onMenuCommand === "function";
          const renderedText = await waitForRender();

          return {
            nodeIntegrationDisabled,
            processHidden,
            bridgeExists,
            hasMenuListener,
            pingRes,
            infoRes,
            secRes,
            configRes,
            vaultStatusRes,
            hashRoute: window.location.hash,
            renderedContainsBrand: renderedText.includes("Script Studio"),
          };
        })()
      `);

      const passed =
        report?.nodeIntegrationDisabled === true &&
        report?.processHidden === true &&
        report?.bridgeExists === true &&
        report?.hasMenuListener === true &&
        report?.pingRes?.ok === true &&
        report?.pingRes?.data?.pong === true &&
        report?.infoRes?.ok === true &&
        report?.infoRes?.data?.sqliteNativeReady === true &&
        Array.isArray(report?.infoRes?.data?.bundledFonts) &&
        report.infoRes.data.bundledFonts.length > 0 &&
        report?.secRes?.ok === true &&
        report?.secRes?.data?.sandbox === true &&
        report?.secRes?.data?.allowedChannelCount === 103 &&
        report?.configRes?.ok === true &&
        typeof report?.configRes?.data?.defaultVaultPath === "string" &&
        report?.vaultStatusRes?.ok === true &&
        report?.renderedContainsBrand === true;

      console.log(JSON.stringify({ smokeTestPassed: passed, report }, null, 2));
      win.destroy();
      app.exit(passed ? 0 : 1);
    } catch (err) {
      console.error("[SmokeTest] Failed:", err);
      win.destroy();
      app.exit(1);
    }
  });
}

function bootstrap(): void {
  if (!isSmokeTest && !isE2eTest) {
    const gotLock = app.requestSingleInstanceLock();
    if (!gotLock) {
      app.quit();
      return;
    }

    app.on("second-instance", () => {
      const existing = BrowserWindow.getAllWindows()[0];
      if (existing) {
        if (existing.isMinimized()) existing.restore();
        existing.focus();
      }
    });
  }

  app.whenReady().then(async () => {
    logger.info("Lifecycle", "App ready", {
      platform: process.platform,
      arch: process.arch,
      electron: process.versions.electron,
      isSmokeTest,
      isE2eTest,
    });

    if (isSmokeTest) {
      await runSmokeTest();
      return;
    }

    if (isE2eTest) {
      await runElectronE2eSuite();
      return;
    }

    installAssetProtocolHandler(() => {
      const ctx = vaultService.getActiveContext();
      return ctx ? { db: ctx.db, assetsDir: ctx.paths.assetsDir } : null;
    });

    const initialConfig = getAppConfigStore().getConfig();
    if (initialConfig.activeVaultPath) {
      try {
        vaultService.openVault(initialConfig.activeVaultPath);
        void maybeRunAutoBackup(vaultService, initialConfig).catch((err) => {
          logger.warn("Backup", "Startup auto-backup check failed", {
            error: err instanceof Error ? err.message : String(err),
          });
        });
      } catch (err) {
        logger.error("Vault", "Failed to auto-open active Vault on startup", {
          vaultPath: initialConfig.activeVaultPath,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const autoBackupTimer = setInterval(() => {
      const currentConfig = getAppConfigStore().getConfig();
      void maybeRunAutoBackup(vaultService, currentConfig).catch((err) => {
        logger.warn("Backup", "Scheduled auto-backup failed", {
          error: err instanceof Error ? err.message : String(err),
        });
      });
    }, 60 * 60 * 1000);

    registerAllIpcHandlers();
    installApplicationMenu();
    createMainWindow({ show: true, persistBounds: true });

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow({ show: true, persistBounds: true });
      }
    });

    app.once("before-quit", () => {
      clearInterval(autoBackupTimer);
    });
  });

  app.on("before-quit", () => {
    vaultService.closeVault();
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });
}

bootstrap();
