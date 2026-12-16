import { notFound, redirect } from "next/navigation";
import { ScreenplayEditorWorkspace } from "@/components/screenplay/ScreenplayEditorWorkspace";
import { getCurrentUserWithWorkspace } from "@/lib/auth/session";
import {
  DEFAULT_SHORTCUTS,
  EditorShortcutsSchema,
  safeJsonParse,
} from "@/lib/domain/enums";
import { loadScreenplayWorkspacePayload } from "@/lib/screenplay/server";

export default async function ScreenplayEditorPage({
  params,
}: {
  params: Promise<{ id: string; screenplayId: string }>;
}) {
  const ctx = await getCurrentUserWithWorkspace();
  if (!ctx) redirect("/login");

  const { id, screenplayId } = await params;

  const payload = await loadScreenplayWorkspacePayload(
    screenplayId,
    ctx.workspace.id
  );
  if (!payload || payload.project.id !== id) {
    notFound();
  }

  const parsedShortcuts = EditorShortcutsSchema.safeParse(
    safeJsonParse(ctx.user.shortcutsJson, {})
  );
  const userShortcuts = parsedShortcuts.success
    ? parsedShortcuts.data
    : DEFAULT_SHORTCUTS;

  return (
    <ScreenplayEditorWorkspace
      initialData={{
        screenplay: {
          ...payload.screenplay,
          updatedAt: payload.screenplay.updatedAt.toISOString(),
        },
        project: payload.project,
        settings: payload.settings,
        scenes: payload.scenes,
        elements: payload.elements,
        versions: payload.versions.map((v) => ({
          ...v,
          createdAt: v.createdAt.toISOString(),
        })),
        projectCharacters: payload.projectCharacters,
        userShortcuts,
        autosaveIntervalSec: ctx.user.autosaveIntervalSec,
      }}
    />
  );
}
