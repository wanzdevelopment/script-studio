import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { validateProjectForeignKeys } from "@/lib/security/ownership";
import { loadEntityTagsMap, syncEntityTags } from "@/lib/story/tags";

const UpdateNoteSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  content: z.string().max(100000).optional(),
  chapterOrAct: z.string().trim().max(120).optional(),
  sourceUrl: z.string().trim().max(1000).optional(),
  sourceCitation: z.string().trim().max(1000).optional(),
  category: z.string().trim().max(80).optional(),
  characterId: z.string().trim().nullable().optional(),
  sceneId: z.string().trim().nullable().optional(),
  storyElementId: z.string().trim().nullable().optional(),
  tags: z.array(z.string()).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; noteId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, noteId } = await context.params;

    const existing = await prisma.note.findFirst({
      where: {
        id: noteId,
        projectId: id,
        workspaceId: workspace.id,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!existing) return apiError("Note not found", 404);

    const body = await request.json();
    const input = UpdateNoteSchema.parse(body);

    const fkCheck = await validateProjectForeignKeys({
      workspaceId: workspace.id,
      projectId: id,
      characterId: input.characterId,
      sceneId: input.sceneId,
      storyElementId: input.storyElementId,
    });
    if (!fkCheck.ok) return apiError(fkCheck.error, 404);

    const updated = await prisma.note.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.content !== undefined ? { content: input.content } : {}),
        ...(input.chapterOrAct !== undefined
          ? { chapterOrAct: input.chapterOrAct }
          : {}),
        ...(input.sourceUrl !== undefined
          ? { sourceUrl: input.sourceUrl }
          : {}),
        ...(input.sourceCitation !== undefined
          ? { sourceCitation: input.sourceCitation }
          : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.characterId !== undefined
          ? { characterId: input.characterId }
          : {}),
        ...(input.sceneId !== undefined ? { sceneId: input.sceneId } : {}),
        ...(input.storyElementId !== undefined
          ? { storyElementId: input.storyElementId }
          : {}),
      },
      include: {
        character: { select: { id: true, name: true } },
        scene: { select: { id: true, sceneNumber: true, heading: true } },
        storyElement: { select: { id: true, title: true } },
        attachments: {
          select: { id: true, fileName: true, mimeType: true, fileSize: true },
        },
      },
    });

    const tags =
      input.tags !== undefined
        ? await syncEntityTags(workspace.id, "note", updated.id, input.tags)
        : (await loadEntityTagsMap(workspace.id, "note", [updated.id])).get(
            updated.id
          ) ?? [];

    return apiOk({ note: { ...updated, tags } });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; noteId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, noteId } = await context.params;

    const existing = await prisma.note.findFirst({
      where: {
        id: noteId,
        projectId: id,
        workspaceId: workspace.id,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!existing) return apiError("Note not found", 404);

    await prisma.note.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });
    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
