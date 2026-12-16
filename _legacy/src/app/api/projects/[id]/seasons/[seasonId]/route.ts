import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

const UpdateSeasonSchema = z.object({
  seasonNumber: z.number().int().min(1).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  logline: z.string().max(2000).optional(),
  synopsis: z.string().max(10000).optional(),
  seasonArc: z.string().max(5000).optional(),
  notes: z.string().max(10000).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; seasonId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, seasonId } = await context.params;

    const existing = await prisma.season.findFirst({
      where: {
        id: seasonId,
        projectId: id,
        deletedAt: null,
        project: { workspaceId: workspace.id },
      },
      select: { id: true },
    });
    if (!existing) return apiError("Season not found", 404);

    const body = await request.json();
    const input = UpdateSeasonSchema.parse(body);

    const season = await prisma.season.update({
      where: { id: existing.id },
      data: input,
    });

    return apiOk({ season });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; seasonId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, seasonId } = await context.params;

    const existing = await prisma.season.findFirst({
      where: {
        id: seasonId,
        projectId: id,
        deletedAt: null,
        project: { workspaceId: workspace.id },
      },
      select: { id: true },
    });
    if (!existing) return apiError("Season not found", 404);

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.season.update({
        where: { id: existing.id },
        data: { deletedAt: now },
      });

      const episodes = await tx.episode.findMany({
        where: { seasonId: existing.id, deletedAt: null },
        select: { id: true },
      });
      const epIds = episodes.map((e) => e.id);
      if (epIds.length > 0) {
        await tx.episode.updateMany({
          where: { id: { in: epIds } },
          data: { deletedAt: now },
        });
        await tx.screenplay.updateMany({
          where: { episodeId: { in: epIds }, deletedAt: null },
          data: { deletedAt: now },
        });
      }
    });

    return apiOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
