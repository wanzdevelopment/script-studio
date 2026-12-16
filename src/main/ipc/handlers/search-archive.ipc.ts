import { ipcMain } from "electron";
import { IPC_CHANNELS } from "@shared/constants/ipc-channels";
import { GlobalSearchInputSchema } from "@shared/contracts/search.contract";
import { EmptyInputSchema } from "@shared/contracts/system.contract";
import { registerValidatedHandler } from "@main/ipc/handler-factory";
import { getArchiveOverview } from "@main/services/archive.service";
import { globalSearch } from "@main/services/search.service";
import { vaultService } from "@main/services/vault.service";

export function registerSearchArchiveIpcHandlers(): void {
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.ARCHIVE_GET_OVERVIEW,
    EmptyInputSchema,
    () => {
      const ctx = vaultService.requireActiveContext();
      return getArchiveOverview(ctx);
    }
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.SEARCH_GLOBAL,
    GlobalSearchInputSchema,
    (input) => {
      const ctx = vaultService.requireActiveContext();
      return globalSearch(ctx, input);
    }
  );
}
