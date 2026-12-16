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
  DASHBOARD_GET_SUMMARY: "dashboard:get-summary",
  PROJECTS_LIST: "projects:list",
  PROJECTS_CREATE: "projects:create",
  PROJECTS_GET: "projects:get",
  PROJECTS_UPDATE: "projects:update",
  PROJECTS_ARCHIVE: "projects:archive",
  PROJECTS_RESTORE: "projects:restore",
  PROJECTS_DELETE: "projects:delete",
  PROJECTS_DUPLICATE: "projects:duplicate",
  DOCUMENTS_LIST: "documents:list",
  DOCUMENTS_CREATE: "documents:create",
  DOCUMENTS_GET: "documents:get",
  DOCUMENTS_UPDATE: "documents:update",
  DOCUMENTS_RESTORE: "documents:restore",
  DOCUMENTS_DELETE: "documents:delete",
  ATTACHMENTS_UPLOAD: "attachments:upload",
  ATTACHMENTS_DELETE: "attachments:delete",
  ARCHIVE_GET_OVERVIEW: "archive:get-overview",
  SEARCH_GLOBAL: "search:global",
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
