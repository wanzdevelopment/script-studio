import { registerSystemIpcHandlers } from "@main/ipc/handlers/system.ipc";
import { logger } from "@main/infrastructure/logger";

let registered = false;

export function registerAllIpcHandlers(): void {
  if (registered) return;
  registerSystemIpcHandlers();
  registered = true;
  logger.info("IPC", "All Phase 1 IPC handlers registered.");
}
