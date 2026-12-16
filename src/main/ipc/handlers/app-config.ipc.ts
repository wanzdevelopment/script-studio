import { BrowserWindow, dialog, ipcMain } from "electron";
import { IPC_CHANNELS } from "@shared/constants/ipc-channels";
import {
  OpenVaultPathInputSchema,
  UpdateAppPreferencesInputSchema,
  type AppConfigResponse,
  type SelectVaultDirectoryResponse,
} from "@shared/contracts/app-config.contract";
import { EmptyInputSchema } from "@shared/contracts/system.contract";
import { getAppConfigStore } from "@main/infrastructure/app-config-store";
import { registerValidatedHandler } from "@main/ipc/handler-factory";
import { vaultService } from "@main/services/vault.service";

export function registerAppConfigIpcHandlers(): void {
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.APP_GET_CONFIG,
    EmptyInputSchema,
    (): AppConfigResponse => {
      return getAppConfigStore().getConfig();
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.APP_UPDATE_PREFERENCES,
    UpdateAppPreferencesInputSchema,
    (input): AppConfigResponse => {
      return getAppConfigStore().updatePreferences(input);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.APP_SELECT_VAULT_DIRECTORY,
    EmptyInputSchema,
    async (_input, event): Promise<SelectVaultDirectoryResponse> => {
      const parentWindow = BrowserWindow.fromWebContents(event.sender) ?? undefined;
      const store = getAppConfigStore();
      const current = store.getConfig();
      const dialogOptions: Electron.OpenDialogOptions = {
        defaultPath: current.activeVaultPath ?? current.defaultVaultPath,
        properties: ["openDirectory", "createDirectory"],
      };
      const result = parentWindow
        ? await dialog.showOpenDialog(parentWindow, dialogOptions)
        : await dialog.showOpenDialog(dialogOptions);

      if (result.canceled || result.filePaths.length === 0) {
        return { canceled: true, selectedPath: null };
      }

      return {
        canceled: false,
        selectedPath: result.filePaths[0],
      };
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.APP_OPEN_VAULT_PATH,
    OpenVaultPathInputSchema,
    (input): AppConfigResponse => {
      vaultService.openVault(input.vaultPath);
      return getAppConfigStore().setActiveVault(input.vaultPath);
    }
  );
}
