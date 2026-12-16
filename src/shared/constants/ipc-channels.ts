export const IPC_CHANNELS = {
  SYSTEM_PING: "system:ping",
  SYSTEM_GET_INFO: "system:get-info",
  SYSTEM_GET_SECURITY_STATUS: "system:get-security-status",
  APP_GET_CONFIG: "app:get-config",
  APP_UPDATE_PREFERENCES: "app:update-preferences",
  APP_SELECT_VAULT_DIRECTORY: "app:select-vault-directory",
  APP_OPEN_VAULT_PATH: "app:open-vault-path",
  VAULT_GET_STATUS: "vault:get-status",
  VAULT_VERIFY_INTEGRITY: "vault:verify-integrity",
  VAULT_SELECT_LEGACY_DB: "vault:select-legacy-db",
  VAULT_IMPORT_LEGACY_DB: "vault:import-legacy-db",
  VAULT_LIST_RECOVERY: "vault:list-recovery",
} as const;

export const IPC_EVENTS = {
  APP_MENU_COMMAND: "app:menu-command",
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

export const ALLOWED_IPC_CHANNELS: ReadonlySet<string> = new Set<string>(
  Object.values(IPC_CHANNELS)
);

export function isAllowedIpcChannel(channel: string): channel is IpcChannel {
  return ALLOWED_IPC_CHANNELS.has(channel);
}
