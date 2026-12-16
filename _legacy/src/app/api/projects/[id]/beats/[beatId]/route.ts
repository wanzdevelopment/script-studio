import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/domain/enums";
import { validateProjectForeignKeys } from "@/lib/security/ownership";

const UpdateBeatSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(10000).optional(),
  storyFunction: z.string().max(2000).optional(),
  conflict: z.string().max(4000).optional(),
  emotionalChange: z.string().max(2000).optional(),
  storyStructureId: z.string().trim().nullable().optional(),
  sectionKey: z.string().trim().max(100).optional(),
  sceneId: z.string().trim().nullable().optional(),
  characterIds: z.array(z.string()).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; beatId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, beatId } = await context.params;

    const existing = await prisma.storyBeat.findFirst({
      where: {
        id: beatId,
        projectId: id,
        project: { workspaceId: workspace.id },
      },
      select: { id: true },
    });
    if (!existing) return apiError("Beat not found", 404);

    const body = await request.json();
    const input = UpdateBeatSchema.parse(body);

    const fkCheck = await validateProjectForeignKeys({
      workspaceId: workspace.id,
      projectId: id,
      storyStructureId: input.storyStructureId,
      sceneId: input.sceneId,
      characterIds: input.characterIds,
    });
    if (!fkCheck.ok) return apiError(fkCheck.error, 404);

    const updated = await prisma.storyBeat.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.storyFunction !== undefined
          ? { storyFunction: input.storyFunction }
          : {}),
        ...(input.conflict !== undefined ? { conflict: input.conflict } : {}),
        ...(input.emotionalChange !== undefined
          ? { emotionalChange: input.emotionalChange }
          : {}),
        ...(input.storyStructureId !== undefined
          ? { storyStructureId: input.storyStructureId }
          : {}),
        ...(input.sectionKey !== undefined
          ? { sectionKey: input.sectionKey }
          : {}),
        ...(input.sceneId !== undefined ? { sceneId: input.sceneId } : {}),
        ...(input.characterIds !== undefined
          ? { characterIdsJson: JSON.stringify(input.characterIds) }
          : {}),
      },
      include: {
        scene: {
          select: { id: true, sceneNumber: true, heading: true, screenplayId: true },
        },
        storyStructure: { select: { id: true, name: true } },
      },
    });

    return apiOk({
      beat: {
        ...updated,
        characterIds: safeJsonParse<string[]>(updated.characterIdsJson, []),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; beatId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, beatId } = await context.params;

    const existing = await prisma.storyBeat.findFirst({
      where: {
        id: beatId,
        projectId: id,
        project: { workspaceId: workspace.id },
      },
      select: { id: true },
    });
    if (!existing) return apiError("Beat not found", 404);

    await prisma.storyBeat.delete({ where: { id: existing.id } });
    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
