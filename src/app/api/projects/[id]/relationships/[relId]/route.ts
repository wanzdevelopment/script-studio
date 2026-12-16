import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { RELATIONSHIP_TYPES } from "@/lib/story/templates";

const UpdateRelSchema = z.object({
  relationshipType: z.enum(RELATIONSHIP_TYPES).optional(),
  customLabel: z.string().trim().max(120).optional(),
  description: z.string().max(2000).optional(),
  isBidirectional: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; relId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, relId } = await context.params;

    const existing = await prisma.characterRelationship.findFirst({
      where: { id: relId, projectId: id, project: { workspaceId: workspace.id } },
      select: { id: true },
    });
    if (!existing) return apiError("Relationship not found", 404);

    const body = await request.json();
    const input = UpdateRelSchema.parse(body);

    const relationship = await prisma.characterRelationship.update({
      where: { id: existing.id },
      data: input,
      include: {
        sourceCharacter: { select: { id: true, name: true, role: true } },
        targetCharacter: { select: { id: true, name: true, role: true } },
      },
    });

    return apiOk({ relationship });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; relId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, relId } = await context.params;

    const existing = await prisma.characterRelationship.findFirst({
      where: { id: relId, projectId: id, project: { workspaceId: workspace.id } },
      select: { id: true },
    });
    if (!existing) return apiError("Relationship not found", 404);

    await prisma.characterRelationship.delete({ where: { id: existing.id } });
    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
