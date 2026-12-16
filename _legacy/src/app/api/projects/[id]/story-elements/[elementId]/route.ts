import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { STORY_ELEMENT_CATEGORIES } from "@/lib/story/templates";

const UpdateElementSchema = z.object({
  category: z.enum(STORY_ELEMENT_CATEGORIES).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  summary: z.string().max(1000).optional(),
  content: z.string().max(30000).optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; elementId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, elementId } = await context.params;

    const existing = await prisma.storyElement.findFirst({
      where: {
        id: elementId,
        projectId: id,
        deletedAt: null,
        project: { workspaceId: workspace.id },
      },
      select: { id: true },
    });
    if (!existing) return apiError("Story element not found", 404);

    const body = await request.json();
    const input = UpdateElementSchema.parse(body);

    const element = await prisma.storyElement.update({
      where: { id: existing.id },
      data: input,
    });

    return apiOk({ element });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; elementId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, elementId } = await context.params;

    const existing = await prisma.storyElement.findFirst({
      where: {
        id: elementId,
        projectId: id,
        deletedAt: null,
        project: { workspaceId: workspace.id },
      },
      select: { id: true },
    });
    if (!existing) return apiError("Story element not found", 404);

    await prisma.storyElement.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
