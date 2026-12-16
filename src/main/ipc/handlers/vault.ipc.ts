import fs from "node:fs";
import path from "node:path";
import { BrowserWindow, dialog, ipcMain } from "electron";
import { IPC_CHANNELS } from "@shared/constants/ipc-channels";
import { EmptyInputSchema } from "@shared/contracts/system.contract";
import {
  LegacyImportInputSchema,
  type LegacyImportReport,
  type RecoverySnapshotSummary,
  type SelectLegacyDbResponse,
  type VaultIntegrityReport,
  type VaultStatusResponse,
} from "@shared/contracts/vault.contract";
import { registerValidatedHandler } from "@main/ipc/handler-factory";
import { importLegacyPrismaDatabase } from "@main/services/legacy-importer.service";
import { vaultService } from "@main/services/vault.service";

export function registerVaultIpcHandlers(): void {
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.VAULT_GET_STATUS,
    EmptyInputSchema,
    (): VaultStatusResponse => {
      return vaultService.getStatus();
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.VAULT_VERIFY_INTEGRITY,
    EmptyInputSchema,
    (): VaultIntegrityReport => {
      return vaultService.verifyIntegrity();
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.VAULT_SELECT_LEGACY_DB,
    EmptyInputSchema,
    async (_input, event): Promise<SelectLegacyDbResponse> => {
      const parentWindow =
        BrowserWindow.fromWebContents(event.sender) ?? undefined;
      const dialogOptions: Electron.OpenDialogOptions = {
        properties: ["openFile"],
        filters: [
          { name: "SQLite Database", extensions: ["db", "sqlite", "sqlite3"] },
          { name: "All Files", extensions: ["*"] },
        ],
      };

      const result = parentWindow
        ? await dialog.showOpenDialog(parentWindow, dialogOptions)
        : await dialog.showOpenDialog(dialogOptions);

      if (result.canceled || result.filePaths.length === 0) {
        return {
          canceled: true,
          selectedPath: null,
          detectedStorageDir: null,
        };
      }

      const selectedPath = result.filePaths[0];
      const candidateStorage = path.resolve(
        path.dirname(selectedPath),
        "..",
        "storage",
        "uploads"
      );

      return {
        canceled: false,
        selectedPath,
        detectedStorageDir: fs.existsSync(candidateStorage)
          ? candidateStorage
          : null,
      };
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.VAULT_IMPORT_LEGACY_DB,
    LegacyImportInputSchema,
    (input): LegacyImportReport => {
      const ctx = vaultService.requireActiveContext();
      const report = importLegacyPrismaDatabase(ctx, {
        legacyDbPath: input.legacyDbPath,
        legacyStorageDir: input.legacyStorageDir,
      });
      vaultService.refreshPrimaryWorkspace();
      return report;
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.VAULT_LIST_RECOVERY,
    EmptyInputSchema,
    (): RecoverySnapshotSummary[] => {
      return vaultService.listRecovery();
    }
  );
}
