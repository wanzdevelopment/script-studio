import { contextBridge, ipcRenderer } from "electron";
import { IPC_CHANNELS } from "@shared/constants/ipc-channels";
import type { IpcResult } from "@shared/contracts/ipc-envelope";
import type {
  PingInput,
  PingResponse,
  SecurityStatusResponse,
  SystemInfoResponse,
} from "@shared/contracts/system.contract";

export interface ScriptStudioApi {
  system: {
    ping: (input?: PingInput) => Promise<IpcResult<PingResponse>>;
    getInfo: () => Promise<IpcResult<SystemInfoResponse>>;
    getSecurityStatus: () => Promise<IpcResult<SecurityStatusResponse>>;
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
};

contextBridge.exposeInMainWorld("scriptStudio", scriptStudioApi);
