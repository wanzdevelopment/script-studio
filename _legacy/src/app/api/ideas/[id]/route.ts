import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { loadEntityTagsMap, syncEntityTags } from "@/lib/story/tags";

const UpdateIdeaSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  coreConcept: z.string().max(10000).optional(),
  inspiration: z.string().max(4000).optional(),
  genre: z.string().trim().max(120).optional(),
  theme: z.string().trim().max(500).optional(),
  category: z.string().trim().max(80).optional(),
  notes: z.string().max(20000).optional(),
  isFavorite: z.boolean().optional(),
  referenceAttachmentId: z.string().nullable().optional(),
  projectId: z.string().trim().nullable().optional(),
  tags: z.array(z.string()).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const idea = await prisma.idea.findFirst({
      where: { id, workspaceId: workspace.id, deletedAt: null },
    });
    if (!idea) return apiError("Idea not found", 404);

    const tagsMap = await loadEntityTagsMap(workspace.id, "idea", [idea.id]);
    return apiOk({ idea: { ...idea, tags: tagsMap.get(idea.id) ?? [] } });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const existing = await prisma.idea.findFirst({
      where: { id, workspaceId: workspace.id, deletedAt: null },
      select: { id: true },
    });
    if (!existing) return apiError("Idea not found", 404);

    const body = await request.json();
    const input = UpdateIdeaSchema.parse(body);

    if (input.referenceAttachmentId) {
      const att = await prisma.attachment.findFirst({
        where: { id: input.referenceAttachmentId, workspaceId: workspace.id },
        select: { id: true },
      });
      if (!att) return apiError("Attachment not found", 404);
    }

    const updated = await prisma.idea.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.coreConcept !== undefined
          ? { coreConcept: input.coreConcept }
          : {}),
        ...(input.inspiration !== undefined
          ? { inspiration: input.inspiration }
          : {}),
        ...(input.genre !== undefined ? { genre: input.genre } : {}),
        ...(input.theme !== undefined ? { theme: input.theme } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.isFavorite !== undefined
          ? { isFavorite: input.isFavorite }
          : {}),
        ...(input.referenceAttachmentId !== undefined
          ? { referenceAttachmentId: input.referenceAttachmentId }
          : {}),
        ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
      },
    });

    const tags =
      input.tags !== undefined
        ? await syncEntityTags(workspace.id, "idea", updated.id, input.tags)
        : (await loadEntityTagsMap(workspace.id, "idea", [updated.id])).get(
            updated.id
          ) ?? [];

    return apiOk({ idea: { ...updated, tags } });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const existing = await prisma.idea.findFirst({
      where: { id, workspaceId: workspace.id, deletedAt: null },
      select: { id: true },
    });
    if (!existing) return apiError("Idea not found", 404);

    await prisma.idea.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
