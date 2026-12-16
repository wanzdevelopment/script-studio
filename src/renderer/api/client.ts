import type {
  AppConfigResponse,
  MenuCommand,
  OpenVaultPathInput,
  SelectVaultDirectoryResponse,
  UpdateAppPreferencesInput,
} from "@shared/contracts/app-config.contract";
import type { IpcErrorCode, IpcResult } from "@shared/contracts/ipc-envelope";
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

export class DesktopApiError extends Error {
  readonly code: IpcErrorCode;
  readonly details?: unknown;

  constructor(code: IpcErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "DesktopApiError";
    this.code = code;
    this.details = details;
  }
}

export function unwrapIpcResult<T>(result: IpcResult<T>): T {
  if (result.ok) {
    return result.data;
  }
  throw new DesktopApiError(
    result.error.code,
    result.error.message,
    result.error.details
  );
}

export const desktopApi = {
  system: {
    async ping(input?: PingInput): Promise<PingResponse> {
      return unwrapIpcResult(await window.scriptStudio.system.ping(input));
    },
    async getInfo(): Promise<SystemInfoResponse> {
      return unwrapIpcResult(await window.scriptStudio.system.getInfo());
    },
    async getSecurityStatus(): Promise<SecurityStatusResponse> {
      return unwrapIpcResult(
        await window.scriptStudio.system.getSecurityStatus()
      );
    },
  },
  app: {
    async getConfig(): Promise<AppConfigResponse> {
      return unwrapIpcResult(await window.scriptStudio.app.getConfig());
    },
    async updatePreferences(
      input: UpdateAppPreferencesInput
    ): Promise<AppConfigResponse> {
      return unwrapIpcResult(
        await window.scriptStudio.app.updatePreferences(input)
      );
    },
    async selectVaultDirectory(): Promise<SelectVaultDirectoryResponse> {
      return unwrapIpcResult(
        await window.scriptStudio.app.selectVaultDirectory()
      );
    },
    async openVaultPath(
      input: OpenVaultPathInput
    ): Promise<AppConfigResponse> {
      return unwrapIpcResult(await window.scriptStudio.app.openVaultPath(input));
    },
    onMenuCommand(listener: (command: MenuCommand) => void): () => void {
      return window.scriptStudio.app.onMenuCommand(listener);
    },
  },
  vault: {
    async getStatus(): Promise<VaultStatusResponse> {
      return unwrapIpcResult(await window.scriptStudio.vault.getStatus());
    },
    async verifyIntegrity(): Promise<VaultIntegrityReport> {
      return unwrapIpcResult(await window.scriptStudio.vault.verifyIntegrity());
    },
    async selectLegacyDb(): Promise<SelectLegacyDbResponse> {
      return unwrapIpcResult(await window.scriptStudio.vault.selectLegacyDb());
    },
    async importLegacyDb(
      input: LegacyImportInput
    ): Promise<LegacyImportReport> {
      return unwrapIpcResult(
        await window.scriptStudio.vault.importLegacyDb(input)
      );
    },
    async listRecovery(): Promise<RecoverySnapshotSummary[]> {
      return unwrapIpcResult(await window.scriptStudio.vault.listRecovery());
    },
  },
};
