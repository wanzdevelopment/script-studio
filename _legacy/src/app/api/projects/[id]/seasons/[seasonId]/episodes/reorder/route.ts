import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

const ReorderEpisodesSchema = z.object({
  orderedEpisodeIds: z.array(z.string().trim().min(1)).min(1),
  renumber: z.boolean().optional().default(true),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; seasonId: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id, seasonId } = await context.params;

    const season = await prisma.season.findFirst({
      where: {
        id: seasonId,
        projectId: id,
        deletedAt: null,
        project: { workspaceId: workspace.id },
      },
      include: {
        episodes: {
          where: { deletedAt: null },
          orderBy: { sortOrder: "asc" },
          select: { id: true },
        },
      },
    });
    if (!season) return apiError("Season not found", 404);

    const body = await request.json();
    const input = ReorderEpisodesSchema.parse(body);

    const validIds = new Set(season.episodes.map((e) => e.id));
    const orderedIds = input.orderedEpisodeIds.filter((eid) => validIds.has(eid));
    for (const e of season.episodes) {
      if (!orderedIds.includes(e.id)) orderedIds.push(e.id);
    }

    await prisma.$transaction(
      orderedIds.map((eid, idx) =>
        prisma.episode.update({
          where: { id: eid },
          data: {
            sortOrder: idx,
            ...(input.renumber ? { episodeNumber: idx + 1 } : {}),
          },
        })
      )
    );

    const episodes = await prisma.episode.findMany({
      where: { seasonId: season.id, deletedAt: null },
      orderBy: { sortOrder: "asc" },
    });

    return apiOk({ episodes });
  } catch (err) {
    return handleApiError(err);
  }
}
