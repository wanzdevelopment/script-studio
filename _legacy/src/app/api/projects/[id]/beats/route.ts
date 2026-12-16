import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/domain/enums";
import { validateProjectForeignKeys } from "@/lib/security/ownership";

const CreateBeatSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(10000).optional().default(""),
  storyFunction: z.string().max(2000).optional().default(""),
  conflict: z.string().max(4000).optional().default(""),
  emotionalChange: z.string().max(2000).optional().default(""),
  storyStructureId: z.string().trim().nullable().optional(),
  sectionKey: z.string().trim().max(100).optional().default(""),
  sceneId: z.string().trim().nullable().optional(),
  episodeId: z.string().trim().nullable().optional(),
  characterIds: z.array(z.string()).optional().default([]),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const episodeId = searchParams.get("episodeId") || "";

    const project = await prisma.project.findFirst({
      where: { id, workspaceId: workspace.id, deletedAt: null },
      select: { id: true },
    });
    if (!project) return apiError("Project not found", 404);

    const beats = await prisma.storyBeat.findMany({
      where: {
        projectId: project.id,
        ...(episodeId ? { episodeId } : {}),
      },
      include: {
        scene: {
          select: { id: true, sceneNumber: true, heading: true, screenplayId: true },
        },
        storyStructure: { select: { id: true, name: true } },
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });

    return apiOk({
      beats: beats.map((b) => ({
        ...b,
        characterIds: safeJsonParse<string[]>(b.characterIdsJson, []),
      })),
    });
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
    const input = CreateBeatSchema.parse(body);

    const fkCheck = await validateProjectForeignKeys({
      workspaceId: workspace.id,
      projectId: project.id,
      storyStructureId: input.storyStructureId,
      episodeId: input.episodeId,
      sceneId: input.sceneId,
      characterIds: input.characterIds,
    });
    if (!fkCheck.ok) return apiError(fkCheck.error, 404);

    const count = await prisma.storyBeat.count({
      where: { projectId: project.id },
    });

    const beat = await prisma.storyBeat.create({
      data: {
        projectId: project.id,
        storyStructureId: input.storyStructureId || null,
        sectionKey: input.sectionKey,
        episodeId: input.episodeId || null,
        sceneId: input.sceneId || null,
        title: input.title,
        description: input.description,
        storyFunction: input.storyFunction,
        conflict: input.conflict,
        emotionalChange: input.emotionalChange,
        characterIdsJson: JSON.stringify(input.characterIds),
        sortOrder: count,
      },
      include: {
        scene: {
          select: { id: true, sceneNumber: true, heading: true, screenplayId: true },
        },
        storyStructure: { select: { id: true, name: true } },
      },
    });

    return apiOk(
      {
        beat: {
          ...beat,
          characterIds: input.characterIds,
        },
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
