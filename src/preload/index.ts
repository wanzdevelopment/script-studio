import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import { IPC_CHANNELS, IPC_EVENTS } from "@shared/constants/ipc-channels";
import type {
  AppConfigResponse,
  MenuCommand,
  OpenVaultPathInput,
  SelectVaultDirectoryResponse,
  UpdateAppPreferencesInput,
} from "@shared/contracts/app-config.contract";
import type { IpcResult } from "@shared/contracts/ipc-envelope";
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
};

contextBridge.exposeInMainWorld("scriptStudio", scriptStudioApi);
