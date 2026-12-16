import fs from "node:fs";
import path from "node:path";
import { BrowserWindow, dialog, ipcMain } from "electron";
import { IPC_CHANNELS } from "@shared/constants/ipc-channels";
import {
  CreateBackupInputSchema,
  DeleteBackupInputSchema,
  ExportBackupCopyInputSchema,
  RestoreBackupInputSchema,
  VerifyBackupInputSchema,
  type BackupRecordDto,
  type BackupVerifyResultDto,
  type CreateBackupResultDto,
  type ExportBackupCopyResultDto,
  type RestoreBackupResultDto,
  type SelectBackupFileResponseDto,
} from "@shared/contracts/backup.contract";
import { EmptyInputSchema } from "@shared/contracts/system.contract";
import { getAppConfigStore } from "@main/infrastructure/app-config-store";
import { registerValidatedHandler } from "@main/ipc/handler-factory";
import { getBackupRecordById } from "@main/database/repositories/backup-record.repository";
import {
  copyBackupArchiveToDestination,
  createVaultBackup,
  deleteVaultBackup,
  listVaultBackups,
  restoreVaultFromBackup,
  verifyRecordedOrExternalBackup,
} from "@main/services/backup.service";
import { vaultService } from "@main/services/vault.service";

export function registerBackupIpcHandlers(): void {
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.BACKUP_LIST,
    EmptyInputSchema,
    (): BackupRecordDto[] => {
      const ctx = vaultService.requireActiveContext();
      return listVaultBackups(ctx);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.BACKUP_CREATE,
    CreateBackupInputSchema,
    async (input, event): Promise<CreateBackupResultDto> => {
      const ctx = vaultService.requireActiveContext();
      let externalCopyPath: string | null = null;

      if (input.saveExternalCopy) {
        const parentWindow =
          BrowserWindow.fromWebContents(event.sender) ?? undefined;
        const stamp = new Date().toISOString().slice(0, 10);
        const safeName = ctx.manifest.name.replace(/[<>:"/\\|?*]/g, "_");
        const saveOpts: Electron.SaveDialogOptions = {
          defaultPath: `${safeName}-${stamp}.ssbackup.zip`,
          filters: [
            { name: "Script Studio Backup", extensions: ["zip"] },
            { name: "All Files", extensions: ["*"] },
          ],
        };
        const res = parentWindow
          ? await dialog.showSaveDialog(parentWindow, saveOpts)
          : await dialog.showSaveDialog(saveOpts);

        if (!res.canceled && res.filePath) {
          externalCopyPath = res.filePath.endsWith(".zip")
            ? res.filePath
            : `${res.filePath}.ssbackup.zip`;
        }
      }

      const config = getAppConfigStore().getConfig();
      return createVaultBackup(vaultService, {
        backupType: input.backupType,
        notes: input.notes,
        externalCopyPath,
        maxAutoBackups: config.maxAutoBackups,
      });
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.BACKUP_SELECT_FILE,
    EmptyInputSchema,
    async (_input, event): Promise<SelectBackupFileResponseDto> => {
      const ctx = vaultService.getActiveContext();
      const parentWindow =
        BrowserWindow.fromWebContents(event.sender) ?? undefined;
      const dialogOpts: Electron.OpenDialogOptions = {
        defaultPath: ctx?.paths.backupsDir,
        properties: ["openFile"],
        filters: [
          { name: "Script Studio Backup", extensions: ["zip"] },
          { name: "All Files", extensions: ["*"] },
        ],
      };

      const res = parentWindow
        ? await dialog.showOpenDialog(parentWindow, dialogOpts)
        : await dialog.showOpenDialog(dialogOpts);

      if (res.canceled || res.filePaths.length === 0) {
        return { canceled: true, filePath: null };
      }

      return { canceled: false, filePath: res.filePaths[0] };
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.BACKUP_VERIFY,
    VerifyBackupInputSchema,
    async (input): Promise<BackupVerifyResultDto> => {
      const ctx = vaultService.requireActiveContext();
      return verifyRecordedOrExternalBackup(ctx, input);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.BACKUP_RESTORE,
    RestoreBackupInputSchema,
    async (input): Promise<RestoreBackupResultDto> => {
      return restoreVaultFromBackup(vaultService, input);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.BACKUP_DELETE,
    DeleteBackupInputSchema,
    (input): { deleted: true } => {
      const ctx = vaultService.requireActiveContext();
      return deleteVaultBackup(ctx, input.backupId);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.BACKUP_EXPORT_COPY,
    ExportBackupCopyInputSchema,
    async (input, event): Promise<ExportBackupCopyResultDto> => {
      const ctx = vaultService.requireActiveContext();
      const row = getBackupRecordById(ctx.db, ctx.workspaceId, input.backupId);
      if (!row) {
        throw new Error("Backup record not found.");
      }
      if (!fs.existsSync(row.filePath)) {
        throw new Error("Backup file is missing on disk.");
      }

      const parentWindow =
        BrowserWindow.fromWebContents(event.sender) ?? undefined;
      const saveOpts: Electron.SaveDialogOptions = {
        defaultPath: path.basename(row.fileName),
        filters: [
          { name: "Script Studio Backup", extensions: ["zip"] },
          { name: "All Files", extensions: ["*"] },
        ],
      };
      const res = parentWindow
        ? await dialog.showSaveDialog(parentWindow, saveOpts)
        : await dialog.showSaveDialog(saveOpts);

      if (res.canceled || !res.filePath) {
        return {
          canceled: true,
          destinationPath: null,
          fileSize: 0,
          sha256: "",
        };
      }

      const copied = copyBackupArchiveToDestination(
        ctx,
        input.backupId,
        res.filePath
      );
      return {
        canceled: false,
        destinationPath: copied.destinationPath,
        fileSize: copied.fileSize,
        sha256: copied.sha256,
      };
    }
  );
}
