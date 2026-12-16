import { registerAppConfigIpcHandlers } from "@main/ipc/handlers/app-config.ipc";
import { registerBackupIpcHandlers } from "@main/ipc/handlers/backup.ipc";
import { registerCharacterContinuityIpcHandlers } from "@main/ipc/handlers/character-continuity.ipc";
import { registerDocumentIpcHandlers } from "@main/ipc/handlers/documents.ipc";
import { registerIoIpcHandlers } from "@main/ipc/handlers/io.ipc";
import { registerProjectIpcHandlers } from "@main/ipc/handlers/projects.ipc";
import { registerScreenplayIpcHandlers } from "@main/ipc/handlers/screenplay.ipc";
import { registerSearchArchiveIpcHandlers } from "@main/ipc/handlers/search-archive.ipc";
import { registerSeriesIpcHandlers } from "@main/ipc/handlers/series.ipc";
import { registerStoryIpcHandlers } from "@main/ipc/handlers/story.ipc";
import { registerSystemIpcHandlers } from "@main/ipc/handlers/system.ipc";
import { registerVaultIpcHandlers } from "@main/ipc/handlers/vault.ipc";
import { logger } from "@main/infrastructure/logger";

let registered = false;

export function registerAllIpcHandlers(): void {
  if (registered) return;
  registerSystemIpcHandlers();
  registerAppConfigIpcHandlers();
  registerVaultIpcHandlers();
  registerProjectIpcHandlers();
  registerDocumentIpcHandlers();
  registerSearchArchiveIpcHandlers();
  registerStoryIpcHandlers();
  registerSeriesIpcHandlers();
  registerScreenplayIpcHandlers();
  registerCharacterContinuityIpcHandlers();
  registerIoIpcHandlers();
  registerBackupIpcHandlers();
  registered = true;
  logger.info("IPC", "All IPC handlers registered.");
}
