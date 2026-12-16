import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { paginateScreenplay } from "@/lib/screenplay/pagination";
import {
  loadScreenplayWorkspacePayload,
  normalizeElementType,
  resolveScreenplaySettings,
} from "@/lib/screenplay/server";

const ReorderScenesSchema = z.object({
  orderedSceneIds: z.array(z.string().trim().min(1)).min(1),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const screenplay = await prisma.screenplay.findFirst({
      where: {
        id,
        deletedAt: null,
        project: { workspaceId: workspace.id, deletedAt: null },
      },
      include: {
        project: { include: { settings: true } },
        scenes: {
          where: { deletedAt: null },
          orderBy: { sortOrder: "asc" },
        },
        elements: {
          orderBy: { sortOrder: "asc" },
        },
      },
    });
    if (!screenplay) return apiError("Screenplay not found", 404);

    const body = await request.json();
    const input = ReorderScenesSchema.parse(body);

    const existingSceneMap = new Map(screenplay.scenes.map((s) => [s.id, s]));
    const orderedIds = input.orderedSceneIds.filter((sid) =>
      existingSceneMap.has(sid)
    );
    // Append any active scenes omitted from the input list so nothing is ever lost
    for (const s of screenplay.scenes) {
      if (!orderedIds.includes(s.id)) {
        orderedIds.push(s.id);
      }
    }

    const resolvedSettings = resolveScreenplaySettings(
      screenplay.formatStandard || screenplay.project.scriptFormat,
      screenplay.project.settings
    );

    await prisma.$transaction(async (tx) => {
      for (let i = 0; i < orderedIds.length; i += 1) {
        const sid = orderedIds[i];
        await tx.scene.update({
          where: { id: sid },
          data: {
            sortOrder: i,
            ...(resolvedSettings.sceneNumberingRule === "auto_numeric"
              ? { sceneNumber: String(i + 1) }
              : {}),
          },
        });
      }

      // Group elements: pre-scene header elements first, then each scene's elements in new order
      const headerElements = screenplay.elements.filter((e) => !e.sceneId);
      const byScene = new Map<string, typeof screenplay.elements>();
      for (const el of screenplay.elements) {
        if (!el.sceneId) continue;
        if (!byScene.has(el.sceneId)) byScene.set(el.sceneId, []);
        byScene.get(el.sceneId)!.push(el);
      }

      const reorderedElements = [...headerElements];
      for (const sid of orderedIds) {
        const list = byScene.get(sid);
        if (list) reorderedElements.push(...list);
      }

      for (let i = 0; i < reorderedElements.length; i += 1) {
        const el = reorderedElements[i];
        if (el.sortOrder !== i) {
          await tx.scriptElement.update({
            where: { id: el.id },
            data: { sortOrder: i },
          });
        }
      }

      const metrics = paginateScreenplay(
        reorderedElements.map((e, idx) => ({
          id: e.id,
          type: normalizeElementType(e.type),
          content: e.content,
          sortOrder: idx,
          sceneId: e.sceneId,
        })),
        resolvedSettings
      );

      await tx.screenplay.update({
        where: { id: screenplay.id },
        data: {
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
