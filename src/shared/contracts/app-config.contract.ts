import { z } from "zod";
import { UI_LOCALES, UI_THEMES } from "@shared/domain/enums";

export const WindowBoundsSchema = z.object({
  width: z.number().int().min(800).max(8000),
  height: z.number().int().min(560).max(8000),
  x: z.number().int().optional(),
  y: z.number().int().optional(),
  isMaximized: z.boolean().optional(),
});

export type WindowBounds = z.infer<typeof WindowBoundsSchema>;

export interface AppConfigResponse {
  uiLanguage: (typeof UI_LOCALES)[number];
  theme: (typeof UI_THEMES)[number];
  sidebarCollapsed: boolean;
  activeVaultPath: string | null;
  recentVaultPaths: string[];
  defaultVaultPath: string;
  windowBounds?: WindowBounds;
  autoBackupEnabled: boolean;
  autoBackupIntervalHours: number;
  maxAutoBackups: number;
}

export const UpdateAppPreferencesInputSchema = z
  .object({
    uiLanguage: z.enum(UI_LOCALES).optional(),
    theme: z.enum(UI_THEMES).optional(),
    sidebarCollapsed: z.boolean().optional(),
    autoBackupEnabled: z.boolean().optional(),
    autoBackupIntervalHours: z.number().int().min(1).max(168).optional(),
    maxAutoBackups: z.number().int().min(1).max(100).optional(),
  })
  .refine(
    (val) =>
      val.uiLanguage !== undefined ||
      val.theme !== undefined ||
      val.sidebarCollapsed !== undefined ||
      val.autoBackupEnabled !== undefined ||
      val.autoBackupIntervalHours !== undefined ||
      val.maxAutoBackups !== undefined,
    { message: "At least one preference field must be provided." }
  );

export type UpdateAppPreferencesInput = z.infer<
  typeof UpdateAppPreferencesInputSchema
>;

export const OpenVaultPathInputSchema = z.object({
  vaultPath: z.string().trim().min(1).max(1024),
});

export type OpenVaultPathInput = z.infer<typeof OpenVaultPathInputSchema>;

export interface SelectVaultDirectoryResponse {
  canceled: boolean;
  selectedPath: string | null;
}

export type MenuCommand =
  | { type: "navigate"; path: string }
  | { type: "toggle-sidebar" }
  | { type: "toggle-theme" }
  | { type: "toggle-locale" };
