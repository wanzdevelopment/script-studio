import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/domain/enums";
import { validateProjectForeignKeys } from "@/lib/security/ownership";

const UpdateEventSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(10000).optional(),
  storyDateLabel: z.string().trim().max(120).optional(),
  chronologyOrder: z.number().int().optional(),
  narrativeOrder: z.number().int().optional(),
  location: z.string().trim().max(200).optional(),
  storylineTrack: z.string().trim().max(120).optional(),
  sceneId: z.string().trim().nullable().optional(),
  characterIds: z.array(z.string()).optional(),
  notes: z.string().max(10000).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; eventId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, eventId } = await context.params;

    const existing = await prisma.timelineEvent.findFirst({
      where: {
        id: eventId,
        projectId: id,
        project: { workspaceId: workspace.id },
      },
      select: { id: true },
    });
    if (!existing) return apiError("Timeline event not found", 404);

    const body = await request.json();
    const input = UpdateEventSchema.parse(body);

    const fkCheck = await validateProjectForeignKeys({
      workspaceId: workspace.id,
      projectId: id,
      sceneId: input.sceneId,
      characterIds: input.characterIds,
    });
    if (!fkCheck.ok) return apiError(fkCheck.error, 404);

    const updated = await prisma.timelineEvent.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.storyDateLabel !== undefined
          ? { storyDateLabel: input.storyDateLabel }
          : {}),
        ...(input.chronologyOrder !== undefined
          ? { chronologyOrder: input.chronologyOrder }
          : {}),
        ...(input.narrativeOrder !== undefined
          ? { narrativeOrder: input.narrativeOrder }
          : {}),
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.storylineTrack !== undefined
          ? { storylineTrack: input.storylineTrack }
          : {}),
        ...(input.sceneId !== undefined ? { sceneId: input.sceneId } : {}),
        ...(input.characterIds !== undefined
          ? { characterIdsJson: JSON.stringify(input.characterIds) }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
      include: {
        scene: {
          select: { id: true, sceneNumber: true, heading: true, screenplayId: true },
        },
      },
    });

    return apiOk({
      event: {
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
  context: { params: Promise<{ id: string; eventId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, eventId } = await context.params;

    const existing = await prisma.timelineEvent.findFirst({
      where: {
        id: eventId,
        projectId: id,
        project: { workspaceId: workspace.id },
      },
      select: { id: true },
    });
    if (!existing) return apiError("Timeline event not found", 404);

    await prisma.timelineEvent.delete({ where: { id: existing.id } });
    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
