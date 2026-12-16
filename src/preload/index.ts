import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import { IPC_CHANNELS, IPC_EVENTS } from "@shared/constants/ipc-channels";
import type {
  AppConfigResponse,
  MenuCommand,
  OpenVaultPathInput,
  SelectVaultDirectoryResponse,
  UpdateAppPreferencesInput,
} from "@shared/contracts/app-config.contract";
import type {
  ArchiveOverviewDto,
  AttachmentDto,
  CreateDocumentInput,
  DocumentDetailDto,
  DocumentListItemDto,
  ListDocumentsInput,
  UpdateDocumentInput,
  UploadAttachmentInput,
} from "@shared/contracts/document.contract";
import type { IpcResult } from "@shared/contracts/ipc-envelope";
import type {
  CreateProjectInput,
  DashboardSummaryDto,
  ListProjectsInput,
  ProjectDetailDto,
  ProjectListItemDto,
  UpdateProjectInput,
} from "@shared/contracts/project.contract";
import type {
  GlobalSearchInput,
  GlobalSearchResponseDto,
} from "@shared/contracts/search.contract";
import type {
  PingInput,
  PingResponse,
  SecurityStatusResponse,
  SystemInfoResponse,
} from "@shared/contracts/system.contract";
import type {
  LegacyImportInput,
  LegacyImportReport,
  RecoverySnapshotSummary,
  SelectLegacyDbResponse,
  VaultIntegrityReport,
  VaultStatusResponse,
} from "@shared/contracts/vault.contract";

export interface ScriptStudioApi {
  system: {
    ping: (input?: PingInput) => Promise<IpcResult<PingResponse>>;
    getInfo: () => Promise<IpcResult<SystemInfoResponse>>;
    getSecurityStatus: () => Promise<IpcResult<SecurityStatusResponse>>;
  };
  app: {
    getConfig: () => Promise<IpcResult<AppConfigResponse>>;
    updatePreferences: (
      input: UpdateAppPreferencesInput
    ) => Promise<IpcResult<AppConfigResponse>>;
    selectVaultDirectory: () => Promise<IpcResult<SelectVaultDirectoryResponse>>;
    openVaultPath: (
      input: OpenVaultPathInput
    ) => Promise<IpcResult<AppConfigResponse>>;
    onMenuCommand: (listener: (command: MenuCommand) => void) => () => void;
  };
  vault: {
    getStatus: () => Promise<IpcResult<VaultStatusResponse>>;
    verifyIntegrity: () => Promise<IpcResult<VaultIntegrityReport>>;
    selectLegacyDb: () => Promise<IpcResult<SelectLegacyDbResponse>>;
    importLegacyDb: (
      input: LegacyImportInput
    ) => Promise<IpcResult<LegacyImportReport>>;
    listRecovery: () => Promise<IpcResult<RecoverySnapshotSummary[]>>;
  };
  dashboard: {
    getSummary: () => Promise<IpcResult<DashboardSummaryDto>>;
  };
  projects: {
    list: (input?: ListProjectsInput) => Promise<IpcResult<ProjectListItemDto[]>>;
    create: (input: CreateProjectInput) => Promise<IpcResult<ProjectDetailDto>>;
    get: (input: { id: string }) => Promise<IpcResult<ProjectDetailDto>>;
    update: (input: UpdateProjectInput) => Promise<IpcResult<ProjectDetailDto>>;
    archive: (input: {
      id: string;
      archived: boolean;
    }) => Promise<IpcResult<ProjectListItemDto>>;
    restore: (input: { id: string }) => Promise<IpcResult<ProjectListItemDto>>;
    delete: (input: {
      id: string;
      permanent?: boolean;
    }) => Promise<IpcResult<{ deleted: true; permanent: boolean }>>;
    duplicate: (input: { id: string }) => Promise<IpcResult<ProjectDetailDto>>;
  };
  documents: {
    list: (
      input?: ListDocumentsInput
    ) => Promise<IpcResult<DocumentListItemDto[]>>;
    create: (input: CreateDocumentInput) => Promise<IpcResult<DocumentDetailDto>>;
    get: (input: { id: string }) => Promise<IpcResult<DocumentDetailDto>>;
    update: (input: UpdateDocumentInput) => Promise<IpcResult<DocumentDetailDto>>;
    restore: (input: { id: string }) => Promise<IpcResult<DocumentDetailDto>>;
    delete: (input: {
      id: string;
      permanent?: boolean;
    }) => Promise<IpcResult<{ deleted: true; permanent: boolean }>>;
  };
  attachments: {
    upload: (input: UploadAttachmentInput) => Promise<IpcResult<AttachmentDto>>;
    delete: (input: { id: string }) => Promise<IpcResult<{ deleted: true }>>;
  };
  archive: {
    getOverview: () => Promise<IpcResult<ArchiveOverviewDto>>;
  };
  search: {
    global: (
      input: GlobalSearchInput
    ) => Promise<IpcResult<GlobalSearchResponseDto>>;
  };
}

const scriptStudioApi: ScriptStudioApi = {
  system: {
    ping: (input?: PingInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_PING, input),
    getInfo: () => ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_GET_INFO),
    getSecurityStatus: () =>
      ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_GET_SECURITY_STATUS),
  },
  app: {
    getConfig: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_CONFIG),
    updatePreferences: (input: UpdateAppPreferencesInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.APP_UPDATE_PREFERENCES, input),
    selectVaultDirectory: () =>
      ipcRenderer.invoke(IPC_CHANNELS.APP_SELECT_VAULT_DIRECTORY),
    openVaultPath: (input: OpenVaultPathInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.APP_OPEN_VAULT_PATH, input),
    onMenuCommand: (listener: (command: MenuCommand) => void) => {
      const wrapped = (_event: IpcRendererEvent, command: MenuCommand) => {
        listener(command);
      };
      ipcRenderer.on(IPC_EVENTS.APP_MENU_COMMAND, wrapped);
      return () => {
        ipcRenderer.removeListener(IPC_EVENTS.APP_MENU_COMMAND, wrapped);
      };
    },
  },
  vault: {
    getStatus: () => ipcRenderer.invoke(IPC_CHANNELS.VAULT_GET_STATUS),
    verifyIntegrity: () =>
      ipcRenderer.invoke(IPC_CHANNELS.VAULT_VERIFY_INTEGRITY),
    selectLegacyDb: () =>
      ipcRenderer.invoke(IPC_CHANNELS.VAULT_SELECT_LEGACY_DB),
    importLegacyDb: (input: LegacyImportInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.VAULT_IMPORT_LEGACY_DB, input),
    listRecovery: () => ipcRenderer.invoke(IPC_CHANNELS.VAULT_LIST_RECOVERY),
  },
  dashboard: {
    getSummary: () => ipcRenderer.invoke(IPC_CHANNELS.DASHBOARD_GET_SUMMARY),
  },
  projects: {
    list: (input?: ListProjectsInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_LIST, input),
    create: (input: CreateProjectInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_CREATE, input),
    get: (input: { id: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_GET, input),
    update: (input: UpdateProjectInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_UPDATE, input),
    archive: (input: { id: string; archived: boolean }) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_ARCHIVE, input),
    restore: (input: { id: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_RESTORE, input),
    delete: (input: { id: string; permanent?: boolean }) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_DELETE, input),
    duplicate: (input: { id: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_DUPLICATE, input),
  },
  documents: {
    list: (input?: ListDocumentsInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_LIST, input),
    create: (input: CreateDocumentInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_CREATE, input),
    get: (input: { id: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_GET, input),
    update: (input: UpdateDocumentInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_UPDATE, input),
    restore: (input: { id: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_RESTORE, input),
    delete: (input: { id: string; permanent?: boolean }) =>
      ipcRenderer.invoke(IPC_CHANNELS.DOCUMENTS_DELETE, input),
  },
  attachments: {
    upload: (input: UploadAttachmentInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.ATTACHMENTS_UPLOAD, input),
    delete: (input: { id: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.ATTACHMENTS_DELETE, input),
  },
  archive: {
    getOverview: () => ipcRenderer.invoke(IPC_CHANNELS.ARCHIVE_GET_OVERVIEW),
  },
  search: {
    global: (input: GlobalSearchInput) =>
      ipcRenderer.invoke(IPC_CHANNELS.SEARCH_GLOBAL, input),
  },
};

contextBridge.exposeInMainWorld("scriptStudio", scriptStudioApi);
