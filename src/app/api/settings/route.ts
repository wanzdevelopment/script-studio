import { z } from "zod";
import { BRAND_CONFIG } from "@/config/brand";
import { apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import {
  EditorShortcutsSchema,
  FONT_FAMILIES,
  PAPER_SIZES,
  SCRIPT_FORMATS,
  UI_LOCALES,
  UI_THEMES,
} from "@/lib/domain/enums";

const UpdateSettingsSchema = z.object({
  displayName: z.string().trim().min(1).max(120).optional(),
  workspaceName: z.string().trim().min(1).max(120).optional(),
  workspaceDescription: z.string().trim().max(1000).optional(),
  uiLanguage: z.enum(UI_LOCALES).optional(),
  defaultWritingLanguage: z.string().trim().min(1).max(40).optional(),
  defaultScriptFormat: z.enum(SCRIPT_FORMATS).optional(),
  defaultPaperSize: z.enum(PAPER_SIZES).optional(),
  defaultFont: z.enum(FONT_FAMILIES).optional(),
  theme: z.enum(UI_THEMES).optional(),
  autosaveIntervalSec: z.number().int().min(2).max(120).optional(),
  shortcuts: EditorShortcutsSchema.optional(),
  editorPrefs: z.record(z.unknown()).optional(),
});

export async function GET() {
  try {
    const { user, workspace } = await requireAuth();
    return apiOk({ user, workspace });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, workspace } = await requireAuth();
    const body = await request.json();
    const input = UpdateSettingsSchema.parse(body);

    const updated = await prisma.$transaction(async (tx) => {
      const nextUser = await tx.user.update({
        where: { id: user.id },
        data: {
          ...(input.displayName !== undefined
            ? { displayName: input.displayName }
            : {}),
          ...(input.uiLanguage !== undefined
            ? { uiLanguage: input.uiLanguage }
            : {}),
          ...(input.defaultWritingLanguage !== undefined
            ? { defaultWritingLanguage: input.defaultWritingLanguage }
            : {}),
          ...(input.defaultScriptFormat !== undefined
            ? { defaultScriptFormat: input.defaultScriptFormat }
            : {}),
          ...(input.defaultPaperSize !== undefined
            ? { defaultPaperSize: input.defaultPaperSize }
            : {}),
          ...(input.defaultFont !== undefined
            ? { defaultFont: input.defaultFont }
            : {}),
          ...(input.theme !== undefined ? { theme: input.theme } : {}),
          ...(input.autosaveIntervalSec !== undefined
            ? { autosaveIntervalSec: input.autosaveIntervalSec }
            : {}),
          ...(input.shortcuts !== undefined
            ? { shortcutsJson: JSON.stringify(input.shortcuts) }
            : {}),
          ...(input.editorPrefs !== undefined
            ? { editorPrefsJson: JSON.stringify(input.editorPrefs) }
            : {}),
        },
        select: {
          id: true,
          email: true,
          displayName: true,
          uiLanguage: true,
          defaultWritingLanguage: true,
          defaultScriptFormat: true,
          defaultPaperSize: true,
          defaultFont: true,
          theme: true,
          autosaveIntervalSec: true,
          shortcutsJson: true,
          editorPrefsJson: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      const nextWorkspace = await tx.workspace.update({
        where: { id: workspace.id },
        data: {
          ...(input.workspaceName !== undefined
            ? { name: input.workspaceName }
            : {}),
          ...(input.workspaceDescription !== undefined
            ? { description: input.workspaceDescription }
            : {}),
        },
      });

      return { user: nextUser, workspace: nextWorkspace };
    });

    const response = apiOk(updated);
    if (input.uiLanguage) {
      response.cookies.set(BRAND_CONFIG.localeCookieName, input.uiLanguage, {
        path: "/",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 365,
      });
    }
    if (input.theme) {
      response.cookies.set(BRAND_CONFIG.themeCookieName, input.theme, {
        path: "/",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 365,
      });
    }

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
