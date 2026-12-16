import type { IpcMain, IpcMainInvokeEvent } from "electron";
import type { ZodType, ZodTypeDef } from "zod";
import { isAllowedIpcChannel } from "@shared/constants/ipc-channels";
import { ipcFail, ipcOk, type IpcResult } from "@shared/contracts/ipc-envelope";
import { logger } from "@main/infrastructure/logger";

export type ValidatedIpcHandler<TParsed, TResult> = (
  input: TParsed,
  event: IpcMainInvokeEvent
) => Promise<TResult> | TResult;

export function registerValidatedHandler<TParsed, TResult>(
  ipcMainInstance: Pick<IpcMain, "handle">,
  channel: string,
  schema: ZodType<TParsed, ZodTypeDef, unknown>,
  handler: ValidatedIpcHandler<TParsed, TResult>
): void {
  if (!isAllowedIpcChannel(channel)) {
    throw new Error(`Attempted to register disallowed IPC channel: ${channel}`);
  }

  ipcMainInstance.handle(
    channel,
    async (event: IpcMainInvokeEvent, rawInput: unknown): Promise<IpcResult<TResult>> => {
      const parsed = schema.safeParse(rawInput);
      if (!parsed.success) {
        return ipcFail(
          "VALIDATION_ERROR",
          `Invalid IPC payload for channel "${channel}"`,
          parsed.error.flatten()
        );
      }

      try {
        const result = await handler(parsed.data, event);
        return ipcOk(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown internal error";
        logger.error("IPC", `Handler error on ${channel}: ${message}`);
        return ipcFail("INTERNAL_ERROR", "An unexpected desktop service error occurred.");
      }
    }
  );
}
