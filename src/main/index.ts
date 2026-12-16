import { app, BrowserWindow } from "electron";
import { logger } from "@main/infrastructure/logger";
import { registerAllIpcHandlers } from "@main/ipc/register-all";
import { createMainWindow } from "@main/window/window-manager";

const isSmokeTest = process.argv.includes("--smoke-test");

async function runSmokeTest(): Promise<void> {
  registerAllIpcHandlers();
  const win = createMainWindow({ show: false });

  const timeout = setTimeout(() => {
    console.error("[SmokeTest] Timed out waiting for window to load.");
    app.exit(1);
  }, 15000);

  win.webContents.once("did-finish-load", async () => {
    clearTimeout(timeout);
    try {
      const report = await win.webContents.executeJavaScript(`
        (async () => {
          const nodeIntegrationDisabled = typeof window.require === "undefined";
          const processHidden = typeof window.process === "undefined";
          const bridgeExists = typeof window.scriptStudio === "object" && window.scriptStudio !== null;
          const pingRes = bridgeExists ? await window.scriptStudio.system.ping({ clientSentAt: Date.now() }) : null;
          const infoRes = bridgeExists ? await window.scriptStudio.system.getInfo() : null;
          const secRes = bridgeExists ? await window.scriptStudio.system.getSecurityStatus() : null;
          return {
            nodeIntegrationDisabled,
            processHidden,
            bridgeExists,
            pingRes,
            infoRes,
            secRes,
          };
        })()
      `);

      const passed =
        report?.nodeIntegrationDisabled === true &&
        report?.processHidden === true &&
        report?.bridgeExists === true &&
        report?.pingRes?.ok === true &&
        report?.pingRes?.data?.pong === true &&
        report?.infoRes?.ok === true &&
        report?.infoRes?.data?.sqliteNativeReady === true &&
        Array.isArray(report?.infoRes?.data?.bundledFonts) &&
        report.infoRes.data.bundledFonts.length > 0 &&
        report?.secRes?.ok === true &&
        report?.secRes?.data?.sandbox === true;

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
  if (!isSmokeTest) {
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
    });

    if (isSmokeTest) {
      await runSmokeTest();
      return;
    }

    registerAllIpcHandlers();
    createMainWindow({ show: true });

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow({ show: true });
      }
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });
}

bootstrap();
