import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { buildSceneHeading } from "@/lib/screenplay/formatting";
import { paginateScreenplay } from "@/lib/screenplay/pagination";
import {
  loadScreenplayWorkspacePayload,
  normalizeElementType,
  resolveScreenplaySettings,
} from "@/lib/screenplay/server";

const PatchSceneSchema = z.object({
  sceneNumber: z.string().trim().max(30).optional(),
  intExt: z.string().trim().max(40).optional(),
  location: z.string().trim().max(200).optional(),
  timeOfDay: z.string().trim().max(60).optional(),
  actLabel: z.string().trim().max(80).optional(),
  synopsis: z.string().trim().max(5000).optional(),
  notes: z.string().trim().max(10000).optional(),
  characterIds: z.array(z.string().trim()).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; sceneId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, sceneId } = await context.params;

    const scene = await prisma.scene.findFirst({
      where: {
        id: sceneId,
        screenplayId: id,
        deletedAt: null,
        screenplay: { deletedAt: null, project: { workspaceId: workspace.id } },
      },
      include: { screenplay: true },
    });
    if (!scene) return apiError("Scene not found", 404);

    const body = await request.json();
    const input = PatchSceneSchema.parse(body);

    const nextIntExt = input.intExt ?? scene.intExt;
    const nextLocation = input.location ?? scene.location;
    const nextTimeOfDay = input.timeOfDay ?? scene.timeOfDay;
    const slugMetaChanged =
      input.intExt !== undefined ||
      input.location !== undefined ||
      input.timeOfDay !== undefined;
    const computedHeading = slugMetaChanged
      ? buildSceneHeading(nextIntExt, nextLocation, nextTimeOfDay)
      : scene.heading;

    await prisma.$transaction(async (tx) => {
      await tx.scene.update({
        where: { id: scene.id },
        data: {
          ...(input.sceneNumber !== undefined
            ? { sceneNumber: input.sceneNumber }
            : {}),
          ...(input.intExt !== undefined ? { intExt: input.intExt } : {}),
          ...(input.location !== undefined ? { location: input.location } : {}),
          ...(input.timeOfDay !== undefined
            ? { timeOfDay: input.timeOfDay }
            : {}),
          ...(slugMetaChanged ? { heading: computedHeading } : {}),
          ...(input.actLabel !== undefined ? { actLabel: input.actLabel } : {}),
          ...(input.synopsis !== undefined ? { synopsis: input.synopsis } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });

      if (slugMetaChanged) {
        const headingEl = await tx.scriptElement.findFirst({
          where: {
            screenplayId: id,
            sceneId: scene.id,
            type: "scene_heading",
          },
          orderBy: { sortOrder: "asc" },
          select: { id: true },
        });
        if (headingEl) {
          await tx.scriptElement.update({
            where: { id: headingEl.id },
            data: { content: computedHeading },
          });
        }
      }

      if (input.characterIds !== undefined) {
        const validChars = await tx.character.findMany({
          where: {
            id: { in: input.characterIds },
            workspaceId: workspace.id,
            deletedAt: null,
          },
          select: { id: true },
        });
        await tx.sceneCharacter.deleteMany({ where: { sceneId: scene.id } });
        if (validChars.length > 0) {
          await tx.sceneCharacter.createMany({
            data: validChars.map((c) => ({
              sceneId: scene.id,
              characterId: c.id,
            })),
          });
        }
      }

      await tx.screenplay.update({
        where: { id },
        data: { updatedAt: new Date() },
      });
    });

    const payload = await loadScreenplayWorkspacePayload(id, workspace.id);
    return apiOk(payload);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; sceneId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, sceneId } = await context.params;

    const screenplay = await prisma.screenplay.findFirst({
      where: {
        id,
        deletedAt: null,
        project: { workspaceId: workspace.id, deletedAt: null },
      },
      include: { project: { include: { settings: true } } },
    });
    if (!screenplay) return apiError("Screenplay not found", 404);

    const scene = await prisma.scene.findFirst({
      where: { id: sceneId, screenplayId: id, deletedAt: null },
    });
    if (!scene) return apiError("Scene not found", 404);

    const resolvedSettings = resolveScreenplaySettings(
      screenplay.formatStandard || screenplay.project.scriptFormat,
      screenplay.project.settings
    );

    await prisma.$transaction(async (tx) => {
      await tx.scriptElement.deleteMany({
        where: { screenplayId: id, sceneId: scene.id },
      });
      await tx.scene.update({
        where: { id: scene.id },
        data: { deletedAt: new Date() },
      });

      const remainingScenes = await tx.scene.findMany({
        where: { screenplayId: id, deletedAt: null },
        orderBy: { sortOrder: "asc" },
      });
      for (let i = 0; i < remainingScenes.length; i += 1) {
        await tx.scene.update({
          where: { id: remainingScenes[i].id },
          data: {
            sortOrder: i,
            ...(resolvedSettings.sceneNumberingRule === "auto_numeric"
              ? { sceneNumber: String(i + 1) }
              : {}),
          },
        });
      }

      const remainingElements = await tx.scriptElement.findMany({
        where: { screenplayId: id },
        orderBy: { sortOrder: "asc" },
      });
      for (let i = 0; i < remainingElements.length; i += 1) {
        if (remainingElements[i].sortOrder !== i) {
          await tx.scriptElement.update({
            where: { id: remainingElements[i].id },
            data: { sortOrder: i },
          });
        }
      }

      const metrics = paginateScreenplay(
        remainingElements.map((e, idx) => ({
          id: e.id,
          type: normalizeElementType(e.type),
          content: e.content,
          sortOrder: idx,
          sceneId: e.sceneId,
        })),
        resolvedSettings
      );

      await tx.screenplay.update({
        where: { id },
        data: {
          pageCount: metrics.pageCount,
          wordCount: metrics.wordCount,
          sceneCount: metrics.sceneCount,
          estimatedRuntimeMin: metrics.estimatedRuntimeMin,
        },
      });
    });

    const payload = await loadScreenplayWorkspacePayload(id, workspace.id);
    return apiOk(payload);
  } catch (err) {
    return handleApiError(err);
  }
}
