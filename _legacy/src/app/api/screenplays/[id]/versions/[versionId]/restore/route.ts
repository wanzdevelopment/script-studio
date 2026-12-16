import crypto from "node:crypto";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/domain/enums";
import type { SnapshotElement } from "@/lib/screenplay/diff";
import { parseSceneHeading } from "@/lib/screenplay/formatting";
import { paginateScreenplay } from "@/lib/screenplay/pagination";
import {
  loadScreenplayWorkspacePayload,
  normalizeElementType,
  resolveScreenplaySettings,
} from "@/lib/screenplay/server";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string; versionId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, versionId } = await context.params;

    const screenplay = await prisma.screenplay.findFirst({
      where: {
        id,
        deletedAt: null,
        project: { workspaceId: workspace.id, deletedAt: null },
      },
      include: {
        project: { include: { settings: true } },
        elements: { orderBy: { sortOrder: "asc" } },
        scenes: true,
        versions: { orderBy: { versionNumber: "desc" } },
      },
    });
    if (!screenplay) return apiError("Screenplay not found", 404);

    const targetVersion = screenplay.versions.find((v) => v.id === versionId);
    if (!targetVersion) return apiError("Version not found", 404);

    const targetElements = safeJsonParse<SnapshotElement[]>(
      targetVersion.snapshotJson,
      []
    );
    const resolvedSettings = resolveScreenplaySettings(
      screenplay.formatStandard || screenplay.project.scriptFormat,
      screenplay.project.settings
    );
    const existingSceneIds = new Set(screenplay.scenes.map((s) => s.id));

    await prisma.$transaction(async (tx) => {
      const topVersionNum = screenplay.versions[0]?.versionNumber ?? 0;

      // 1. Non-destructive automatic safety backup of current live state before restoring
      await tx.screenplayVersion.updateMany({
        where: { screenplayId: screenplay.id },
        data: { isCurrent: false },
      });

      await tx.screenplayVersion.create({
        data: {
          screenplayId: screenplay.id,
          versionNumber: topVersionNum + 1,
          label: `Auto-backup (pre-restore v${targetVersion.versionNumber})`,
          notes: "",
          isCurrent: false,
          snapshotJson: JSON.stringify(
            screenplay.elements.map((e) => ({
              id: e.id,
              type: e.type,
              content: e.content,
              sceneId: e.sceneId,
            }))
          ),
        },
      });

      // 2. Restore scenes & elements from snapshot
      const seenScenes = new Set<string>();
      let activeSceneId: string | null = null;
      let sceneIdx = 0;

      const restoredRows: Array<{
        id: string;
        type: string;
        content: string;
        sortOrder: number;
        sceneId: string | null;
      }> = [];

      for (let i = 0; i < targetElements.length; i += 1) {
        const el = targetElements[i];
        const normType = normalizeElementType(el.type);
        if (normType === "scene_heading") {
          const parsed = parseSceneHeading(el.content);
          if (
            el.sceneId &&
            existingSceneIds.has(el.sceneId) &&
            !seenScenes.has(el.sceneId)
          ) {
            await tx.scene.update({
              where: { id: el.sceneId },
              data: {
                heading: el.content.trim(),
                intExt: parsed.intExt,
                location: parsed.location,
                timeOfDay: parsed.timeOfDay,
                sceneNumber: String(sceneIdx + 1),
                sortOrder: sceneIdx,
                deletedAt: null,
              },
            });
            activeSceneId = el.sceneId;
          } else {
            const newScene = await tx.scene.create({
              data: {
                screenplayId: screenplay.id,
                heading: el.content.trim(),
                intExt: parsed.intExt,
                location: parsed.location,
                timeOfDay: parsed.timeOfDay,
                sceneNumber: String(sceneIdx + 1),
                sortOrder: sceneIdx,
              },
            });
            activeSceneId = newScene.id;
          }
          seenScenes.add(activeSceneId);
          sceneIdx += 1;
        }

        restoredRows.push({
          id: crypto.randomUUID(),
          type: normType,
          content: el.content,
          sortOrder: i,
          sceneId: activeSceneId,
        });
      }

      const toHide = screenplay.scenes
        .filter((s) => !seenScenes.has(s.id) && s.deletedAt === null)
        .map((s) => s.id);
      if (toHide.length > 0) {
        await tx.scene.updateMany({
          where: { id: { in: toHide } },
          data: { deletedAt: new Date() },
        });
      }

      await tx.scriptElement.deleteMany({
        where: { screenplayId: screenplay.id },
      });

      if (restoredRows.length > 0) {
        await tx.scriptElement.createMany({
          data: restoredRows.map((r) => ({
            id: r.id,
            screenplayId: screenplay.id,
            sceneId: r.sceneId,
            type: r.type,
            content: r.content,
            sortOrder: r.sortOrder,
          })),
        });
      }

      // 3. Record restored version entry as current
      const restoredVersion = await tx.screenplayVersion.create({
        data: {
          screenplayId: screenplay.id,
          versionNumber: topVersionNum + 2,
          label: `Restored v${targetVersion.versionNumber} (${targetVersion.label})`,
          notes: targetVersion.notes,
          isCurrent: true,
          snapshotJson: JSON.stringify(
            restoredRows.map((r) => ({
              id: r.id,
              type: r.type,
              content: r.content,
              sceneId: r.sceneId,
            }))
          ),
        },
      });

      const metrics = paginateScreenplay(
        restoredRows.map((r) => ({
          id: r.id,
          type: normalizeElementType(r.type),
          content: r.content,
          sortOrder: r.sortOrder,
          sceneId: r.sceneId,
        })),
        resolvedSettings
      );

      await tx.screenplay.update({
        where: { id: screenplay.id },
        data: {
          currentVersionId: restoredVersion.id,
          pageCount: metrics.pageCount,
          wordCount: metrics.wordCount,
          sceneCount: metrics.sceneCount,
          estimatedRuntimeMin: metrics.estimatedRuntimeMin,
        },
      });
    });

    const payload = await loadScreenplayWorkspacePayload(
      screenplay.id,
      workspace.id
    );
    return apiOk(payload);
  } catch (err) {
    return handleApiError(err);
  }
}
