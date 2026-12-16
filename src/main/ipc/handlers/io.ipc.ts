import { ipcMain } from "electron";
import { z } from "zod";
import { IPC_CHANNELS } from "@shared/constants/ipc-channels";
import {
  CommitImportFileInputSchema,
  ExportToFileInputSchema,
  PreviewImportFileInputSchema,
} from "@shared/contracts/io.contract";
import { registerValidatedHandler } from "@main/ipc/handler-factory";
import {
  commitImportFile,
  exportToFile,
  previewImportFile,
  selectImportFile,
} from "@main/services/io.service";
import { vaultService } from "@main/services/vault.service";

const EmptySchema = z.unknown().optional();

export function registerIoIpcHandlers(): void {
  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.IO_EXPORT_TO_FILE,
    ExportToFileInputSchema,
    (input) => exportToFile(vaultService.requireActiveContext(), input)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.IO_SELECT_IMPORT_FILE,
    EmptySchema,
    () => selectImportFile()
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.IO_PREVIEW_IMPORT_FILE,
    PreviewImportFileInputSchema,
    (input) => previewImportFile(input.filePath)
  );

  registerValidatedHandler(
    ipcMain,
    IPC_CHANNELS.IO_COMMIT_IMPORT_FILE,
    CommitImportFileInputSchema,
    (input) => commitImportFile(vaultService.requireActiveContext(), input)
  );
}
