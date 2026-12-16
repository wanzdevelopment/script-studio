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
  // Phase 5 — Ideas
  IDEAS_LIST: "ideas:list",
  IDEAS_CREATE: "ideas:create",
  IDEAS_UPDATE: "ideas:update",
  IDEAS_DELETE: "ideas:delete",
  IDEAS_CONVERT: "ideas:convert",
  // Phase 5 — Story Development
  STORY_GET_HUB: "story:get-hub",
  STORY_SAVE_SYNOPSIS_SLOT: "story:save-synopsis-slot",
  STORY_UPDATE_BIBLE: "story:update-bible",
  STORY_ELEMENT_CREATE: "story:element-create",
  STORY_ELEMENT_UPDATE: "story:element-update",
  STORY_ELEMENT_DELETE: "story:element-delete",
  STORY_ARC_CREATE: "story:arc-create",
  STORY_ARC_UPDATE: "story:arc-update",
  STORY_ARC_DELETE: "story:arc-delete",
  STORY_STRUCTURE_CREATE: "story:structure-create",
  STORY_STRUCTURE_UPDATE: "story:structure-update",
  STORY_STRUCTURE_DELETE: "story:structure-delete",
  STORY_BEAT_CREATE: "story:beat-create",
  STORY_BEAT_UPDATE: "story:beat-update",
  STORY_BEAT_DELETE: "story:beat-delete",
  STORY_BEAT_REORDER: "story:beat-reorder",
  STORY_TIMELINE_CREATE: "story:timeline-create",
  STORY_TIMELINE_UPDATE: "story:timeline-update",
  STORY_TIMELINE_DELETE: "story:timeline-delete",
  STORY_NOTE_CREATE: "story:note-create",
  STORY_NOTE_UPDATE: "story:note-update",
  STORY_NOTE_DELETE: "story:note-delete",
  // Phase 5 — Series Hub
  SERIES_GET_HUB: "series:get-hub",
  SERIES_SEASON_CREATE: "series:season-create",
  SERIES_SEASON_UPDATE: "series:season-update",
  SERIES_SEASON_DELETE: "series:season-delete",
  SERIES_EPISODE_CREATE: "series:episode-create",
  SERIES_EPISODE_UPDATE: "series:episode-update",
  SERIES_EPISODE_DELETE: "series:episode-delete",
  SERIES_EPISODE_REORDER: "series:episode-reorder",
  // Phase 6 — Screenplay Editor & Pagination
  SCREENPLAYS_CREATE: "screenplays:create",
  SCREENPLAYS_GET: "screenplays:get",
  SCREENPLAYS_SAVE_CONTENT: "screenplays:save-content",
  SCREENPLAYS_UPDATE_SCENE: "screenplays:update-scene",
  SCREENPLAYS_REORDER_SCENES: "screenplays:reorder-scenes",
  SCREENPLAYS_LIST_VERSIONS: "screenplays:list-versions",
  SCREENPLAYS_CREATE_VERSION: "screenplays:create-version",
  SCREENPLAYS_RESTORE_VERSION: "screenplays:restore-version",
  SCREENPLAYS_COMPARE_VERSIONS: "screenplays:compare-versions",
  SCREENPLAYS_WRITE_RECOVERY: "screenplays:write-recovery",
  SCREENPLAYS_CLEAR_RECOVERY: "screenplays:clear-recovery",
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
