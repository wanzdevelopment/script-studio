import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { PROJECT_STATUSES, safeJsonParse } from "@/lib/domain/enums";

const UpdateEpisodeSchema = z.object({
  seasonId: z.string().trim().optional(),
  episodeNumber: z.number().int().min(1).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  logline: z.string().max(2000).optional(),
  synopsis: z.string().max(20000).optional(),
  mainConflict: z.string().max(5000).optional(),
  characterFocus: z.array(z.string()).optional(),
  storyArc: z.string().trim().max(200).optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  notes: z.string().max(20000).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; episodeId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, episodeId } = await context.params;

    const episode = await prisma.episode.findFirst({
      where: {
        id: episodeId,
        projectId: id,
        deletedAt: null,
        project: { workspaceId: workspace.id, deletedAt: null },
      },
      include: {
        season: { select: { id: true, seasonNumber: true, title: true } },
        project: { select: { id: true, title: true } },
        screenplays: {
          where: { deletedAt: null },
          orderBy: { createdAt: "asc" },
          include: {
            versions: {
              orderBy: { versionNumber: "desc" },
              select: {
                id: true,
                versionNumber: true,
                label: true,
                isCurrent: true,
                createdAt: true,
              },
            },
            scenes: {
              where: { deletedAt: null },
              orderBy: { sortOrder: "asc" },
              select: { id: true, sceneNumber: true, heading: true },
            },
          },
        },
        beats: {
          orderBy: { sortOrder: "asc" },
          include: {
            scene: { select: { id: true, sceneNumber: true, heading: true } },
          },
        },
        timelineEvents: {
          orderBy: { chronologyOrder: "asc" },
          include: {
            scene: { select: { id: true, sceneNumber: true, heading: true } },
          },
        },
        notesRel: {
          where: { deletedAt: null },
          orderBy: { updatedAt: "desc" },
        },
      },
    });
    if (!episode) return apiError("Episode not found", 404);

    const [seasons, projectCharacters] = await Promise.all([
      prisma.season.findMany({
        where: { projectId: id, deletedAt: null },
        orderBy: { sortOrder: "asc" },
        select: { id: true, seasonNumber: true, title: true },
      }),
      prisma.character.findMany({
        where: {
          workspaceId: workspace.id,
          deletedAt: null,
          OR: [
            { projectId: id },
            { projectAppearances: { some: { projectId: id } } },
          ],
        },
        select: { id: true, name: true, role: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return apiOk({
      episode: {
        ...episode,
        characterFocus: safeJsonParse<string[]>(episode.characterFocusJson, []),
      },
      seasons,
      projectCharacters,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; episodeId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, episodeId } = await context.params;

    const existing = await prisma.episode.findFirst({
      where: {
        id: episodeId,
        projectId: id,
        deletedAt: null,
        project: { workspaceId: workspace.id },
      },
      select: { id: true, seasonId: true },
    });
    if (!existing) return apiError("Episode not found", 404);

    const body = await request.json();
    const input = UpdateEpisodeSchema.parse(body);

    if (input.seasonId && input.seasonId !== existing.seasonId) {
      const targetSeason = await prisma.season.findFirst({
        where: { id: input.seasonId, projectId: id, deletedAt: null },
        select: { id: true },
      });
      if (!targetSeason) return apiError("Target season not found", 404);
    }

    const { characterFocus, ...scalar } = input;

    const updated = await prisma.episode.update({
      where: { id: existing.id },
      data: {
        ...scalar,
        ...(characterFocus !== undefined
          ? { characterFocusJson: JSON.stringify(characterFocus) }
          : {}),
      },
    });

    return apiOk({
      episode: {
        ...updated,
        characterFocus: safeJsonParse<string[]>(updated.characterFocusJson, []),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; episodeId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, episodeId } = await context.params;

    const existing = await prisma.episode.findFirst({
      where: {
        id: episodeId,
        projectId: id,
        deletedAt: null,
        project: { workspaceId: workspace.id },
      },
      select: { id: true },
    });
    if (!existing) return apiError("Episode not found", 404);

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.episode.update({
        where: { id: existing.id },
        data: { deletedAt: now },
      });
      await tx.screenplay.updateMany({
        where: { episodeId: existing.id, deletedAt: null },
        data: { deletedAt: now },
      });
    });

    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
