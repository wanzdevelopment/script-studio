export type IpcErrorCode =
  | "VALIDATION_ERROR"
  | "FORBIDDEN_CHANNEL"
  | "NOT_FOUND"
  | "CONFLICT"
  | "STORAGE_ERROR"
  | "DATABASE_ERROR"
  | "INTERNAL_ERROR";

export interface IpcErrorPayload {
  code: IpcErrorCode;
  message: string;
  details?: unknown;
}

export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: IpcErrorPayload };

export function ipcOk<T>(data: T): IpcResult<T> {
  return { ok: true, data };
}

export function ipcFail<T = never>(
  code: IpcErrorCode,
  message: string,
  details?: unknown
): IpcResult<T> {
  return {
    ok: false,
    error: details !== undefined ? { code, message, details } : { code, message },
  };
}
