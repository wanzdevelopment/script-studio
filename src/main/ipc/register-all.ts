import { registerAppConfigIpcHandlers } from "@main/ipc/handlers/app-config.ipc";
import { registerSystemIpcHandlers } from "@main/ipc/handlers/system.ipc";
import { logger } from "@main/infrastructure/logger";

let registered = false;

export function registerAllIpcHandlers(): void {
  if (registered) return;
  registerSystemIpcHandlers();
  registerAppConfigIpcHandlers();
  registered = true;
  logger.info("IPC", "All IPC handlers registered.");
}
