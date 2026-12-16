import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { safeJsonParse, STRUCTURE_TYPES } from "@/lib/domain/enums";
import { StoryStructureSectionSchema } from "@/lib/story/templates";

const UpdateStructureSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  templateType: z.enum(STRUCTURE_TYPES).optional(),
  description: z.string().max(4000).optional(),
  sections: z.array(StoryStructureSectionSchema).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; structureId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, structureId } = await context.params;

    const existing = await prisma.storyStructure.findFirst({
      where: {
        id: structureId,
        projectId: id,
        project: { workspaceId: workspace.id },
      },
      select: { id: true },
    });
    if (!existing) return apiError("Structure not found", 404);

    const body = await request.json();
    const input = UpdateStructureSchema.parse(body);

    const updated = await prisma.storyStructure.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.templateType !== undefined
          ? { templateType: input.templateType }
          : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.sections !== undefined
          ? { sectionsJson: JSON.stringify(input.sections) }
          : {}),
      },
    });

    return apiOk({
      structure: {
        ...updated,
        sections: safeJsonParse(updated.sectionsJson, []),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; structureId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, structureId } = await context.params;

    const existing = await prisma.storyStructure.findFirst({
      where: {
        id: structureId,
        projectId: id,
        project: { workspaceId: workspace.id },
      },
      select: { id: true },
    });
    if (!existing) return apiError("Structure not found", 404);

    await prisma.storyStructure.delete({ where: { id: existing.id } });
    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
