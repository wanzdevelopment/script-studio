import { z } from "zod";

export const PingInputSchema = z
  .object({
    clientSentAt: z.number().int().nonnegative().optional(),
  })
  .optional();

export type PingInput = z.infer<typeof PingInputSchema>;

export const EmptyInputSchema = z.undefined().optional();

export interface PingResponse {
  pong: true;
  mainTimestamp: number;
  roundTripHintMs: number | null;
}

export interface SystemInfoResponse {
  productName: string;
  appVersion: string;
  platform: NodeJS.Platform;
  arch: string;
  electronVersion: string;
  chromeVersion: string;
  nodeVersion: string;
  sqliteNativeReady: boolean;
  sqliteVersion: string | null;
  sqliteError: string | null;
  bundledFontsDir: string;
  bundledFonts: string[];
  isPackaged: boolean;
}

export interface SecurityStatusResponse {
  contextIsolation: boolean;
  nodeIntegration: boolean;
  sandbox: boolean;
  webSecurity: boolean;
  webviewTag: boolean;
  cspEnforced: boolean;
  allowedChannelCount: number;
}
