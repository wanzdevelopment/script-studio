import { registerAppConfigIpcHandlers } from "@main/ipc/handlers/app-config.ipc";
import { registerSystemIpcHandlers } from "@main/ipc/handlers/system.ipc";
import { registerVaultIpcHandlers } from "@main/ipc/handlers/vault.ipc";
import { logger } from "@main/infrastructure/logger";

let registered = false;

export function registerAllIpcHandlers(): void {
  if (registered) return;
  registerSystemIpcHandlers();
  registerAppConfigIpcHandlers();
  registerVaultIpcHandlers();
  registered = true;
  logger.info("IPC", "All IPC handlers registered.");
}
