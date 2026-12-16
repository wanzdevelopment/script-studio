import type { IpcMainInvokeEvent } from "electron";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  ALLOWED_IPC_CHANNELS,
  IPC_CHANNELS,
  isAllowedIpcChannel,
} from "@shared/constants/ipc-channels";
import { registerValidatedHandler } from "@main/ipc/handler-factory";

vi.mock("electron", () => ({
  app: {
    isPackaged: false,
    getPath: () => "/tmp/script-studio-test",
  },
}));

describe("IPC Security & Validation Layer", () => {
  it("allows only registered IPC channels and rejects arbitrary names", () => {
    for (const channel of ALLOWED_IPC_CHANNELS) {
      expect(isAllowedIpcChannel(channel)).toBe(true);
    }
    expect(isAllowedIpcChannel("fs:readFile")).toBe(false);
    expect(isAllowedIpcChannel("shell:exec")).toBe(false);
    expect(isAllowedIpcChannel("")).toBe(false);
  });

  it("refuses registering an unregistered IPC channel", () => {
    const mockIpcMain = { handle: vi.fn() };
    expect(() =>
      registerValidatedHandler(
        mockIpcMain,
        "arbitrary:dangerous-channel",
        z.object({}),
        () => ({ ok: true })
      )
    ).toThrow(/disallowed IPC channel/i);
    expect(mockIpcMain.handle).not.toHaveBeenCalled();
  });

  it("validates payload with Zod and invokes handler only on valid input", async () => {
    const handlers = new Map<
      string,
      (event: IpcMainInvokeEvent, payload: unknown) => Promise<unknown>
    >();
    const mockIpcMain = {
      handle: (
        channel: string,
        fn: (event: IpcMainInvokeEvent, payload: unknown) => Promise<unknown>
      ) => {
        handlers.set(channel, fn);
      },
    };
    const spy = vi.fn((input: { clientSentAt?: number } | undefined) => ({
      pong: true,
      echo: input?.clientSentAt ?? null,
    }));

    registerValidatedHandler(
      mockIpcMain,
      IPC_CHANNELS.SYSTEM_PING,
      z.object({ clientSentAt: z.number().int().nonnegative() }).optional(),
      spy
    );

    const registeredFn = handlers.get(IPC_CHANNELS.SYSTEM_PING);
    expect(registeredFn).toBeDefined();
    const fakeEvent = {} as IpcMainInvokeEvent;

    // Invalid input
    const badRes = await registeredFn!(fakeEvent, { clientSentAt: "not-a-number" });
    expect(badRes).toMatchObject({
      ok: false,
      error: { code: "VALIDATION_ERROR" },
    });
    expect(spy).not.toHaveBeenCalled();

    // Valid input
    const goodRes = await registeredFn!(fakeEvent, { clientSentAt: 12345 });
    expect(goodRes).toEqual({
      ok: true,
      data: { pong: true, echo: 12345 },
    });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("masks unexpected internal errors without leaking stack traces", async () => {
    const handlers = new Map<
      string,
      (event: IpcMainInvokeEvent, payload: unknown) => Promise<unknown>
    >();
    const mockIpcMain = {
      handle: (
        channel: string,
        fn: (event: IpcMainInvokeEvent, payload: unknown) => Promise<unknown>
      ) => {
        handlers.set(channel, fn);
      },
    };

    registerValidatedHandler(
      mockIpcMain,
      IPC_CHANNELS.SYSTEM_GET_INFO,
      z.undefined().optional(),
      () => {
        throw new Error("Sensitive /Users/secret/path failure");
      }
    );

    const registeredFn = handlers.get(IPC_CHANNELS.SYSTEM_GET_INFO);
    const res = await registeredFn!({} as IpcMainInvokeEvent, undefined);
    expect(res).toEqual({
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected desktop service error occurred.",
      },
    });
  });
});
