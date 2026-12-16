import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { validateProjectForeignKeys } from "@/lib/security/ownership";
import { loadEntityTagsMap, syncEntityTags } from "@/lib/story/tags";

const CreateNoteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().max(100000).optional().default(""),
  chapterOrAct: z.string().trim().max(120).optional().default(""),
  sourceUrl: z.string().trim().max(1000).optional().default(""),
  sourceCitation: z.string().trim().max(1000).optional().default(""),
  category: z.string().trim().max(80).optional().default("general"),
  characterId: z.string().trim().nullable().optional(),
  sceneId: z.string().trim().nullable().optional(),
  storyElementId: z.string().trim().nullable().optional(),
  episodeId: z.string().trim().nullable().optional(),
  tags: z.array(z.string()).optional().default([]),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const project = await prisma.project.findFirst({
      where: { id, workspaceId: workspace.id, deletedAt: null },
      select: { id: true },
    });
    if (!project) return apiError("Project not found", 404);

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim();
    const characterId = searchParams.get("characterId") || "";
    const sceneId = searchParams.get("sceneId") || "";
    const episodeId = searchParams.get("episodeId") || "";
    const tag = (searchParams.get("tag") || "").trim();

    const notes = await prisma.note.findMany({
      where: {
        workspaceId: workspace.id,
        projectId: project.id,
        deletedAt: null,
        ...(episodeId ? { episodeId } : {}),
        ...(characterId && characterId !== "all" ? { characterId } : {}),
        ...(sceneId && sceneId !== "all" ? { sceneId } : {}),
        ...(q
          ? {
              OR: [
                { title: { contains: q } },
                { content: { contains: q } },
                { sourceCitation: { contains: q } },
                { chapterOrAct: { contains: q } },
              ],
            }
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
      orderBy: { updatedAt: "desc" },
    });

    const tagsMap = await loadEntityTagsMap(
      workspace.id,
      "note",
      notes.map((n) => n.id)
    );

    const enriched = notes
      .map((n) => ({
        ...n,
        tags: tagsMap.get(n.id) ?? [],
      }))
      .filter((n) =>
        tag && tag !== "all" ? n.tags.includes(tag) : true
      );

    return apiOk({ notes: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const project = await prisma.project.findFirst({
      where: { id, workspaceId: workspace.id, deletedAt: null },
      select: { id: true },
    });
    if (!project) return apiError("Project not found", 404);

    const body = await request.json();
    const input = CreateNoteSchema.parse(body);

    const fkCheck = await validateProjectForeignKeys({
      workspaceId: workspace.id,
      projectId: project.id,
      characterId: input.characterId,
      sceneId: input.sceneId,
      storyElementId: input.storyElementId,
      episodeId: input.episodeId,
    });
    if (!fkCheck.ok) return apiError(fkCheck.error, 404);

    const note = await prisma.note.create({
      data: {
        workspaceId: workspace.id,
        projectId: project.id,
        title: input.title,
        content: input.content,
        chapterOrAct: input.chapterOrAct,
        sourceUrl: input.sourceUrl,
        sourceCitation: input.sourceCitation,
        category: input.category,
        characterId: input.characterId || null,
        sceneId: input.sceneId || null,
        storyElementId: input.storyElementId || null,
        episodeId: input.episodeId || null,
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

    const tags = await syncEntityTags(workspace.id, "note", note.id, input.tags);

    return apiOk({ note: { ...note, tags } }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
