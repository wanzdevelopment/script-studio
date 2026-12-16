import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/domain/enums";
import { validateProjectForeignKeys } from "@/lib/security/ownership";

const CreateEventSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(10000).optional().default(""),
  storyDateLabel: z.string().trim().max(120).optional().default(""),
  chronologyOrder: z.number().int().optional(),
  narrativeOrder: z.number().int().optional(),
  location: z.string().trim().max(200).optional().default(""),
  storylineTrack: z.string().trim().max(120).optional().default("main"),
  sceneId: z.string().trim().nullable().optional(),
  episodeId: z.string().trim().nullable().optional(),
  characterIds: z.array(z.string()).optional().default([]),
  notes: z.string().max(10000).optional().default(""),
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

    const events = await prisma.timelineEvent.findMany({
      where: {
        projectId: project.id,
        ...(episodeId ? { episodeId } : {}),
      },
      include: {
        scene: {
          select: { id: true, sceneNumber: true, heading: true, screenplayId: true },
        },
      },
      orderBy: [{ chronologyOrder: "asc" }, { createdAt: "asc" }],
    });

    return apiOk({
      events: events.map((ev) => ({
        ...ev,
        characterIds: safeJsonParse<string[]>(ev.characterIdsJson, []),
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
    const input = CreateEventSchema.parse(body);

    const fkCheck = await validateProjectForeignKeys({
      workspaceId: workspace.id,
      projectId: project.id,
      episodeId: input.episodeId,
      sceneId: input.sceneId,
      characterIds: input.characterIds,
    });
    if (!fkCheck.ok) return apiError(fkCheck.error, 404);

    const count = await prisma.timelineEvent.count({
      where: { projectId: project.id },
    });

    const ev = await prisma.timelineEvent.create({
      data: {
        projectId: project.id,
        episodeId: input.episodeId || null,
        sceneId: input.sceneId || null,
        title: input.title,
        description: input.description,
        storyDateLabel: input.storyDateLabel,
        chronologyOrder: input.chronologyOrder ?? count + 1,
        narrativeOrder: input.narrativeOrder ?? count + 1,
        location: input.location,
        storylineTrack: input.storylineTrack,
        characterIdsJson: JSON.stringify(input.characterIds),
        notes: input.notes,
      },
      include: {
        scene: {
          select: { id: true, sceneNumber: true, heading: true, screenplayId: true },
        },
      },
    });

    return apiOk(
      { event: { ...ev, characterIds: input.characterIds } },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
