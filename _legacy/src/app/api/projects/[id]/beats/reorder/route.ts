import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

const ReorderBeatsSchema = z.object({
  orderedBeatIds: z.array(z.string().trim().min(1)).min(1),
});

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
    const input = ReorderBeatsSchema.parse(body);

    const existingBeats = await prisma.storyBeat.findMany({
      where: { projectId: project.id },
      orderBy: { sortOrder: "asc" },
      select: { id: true },
    });

    const validSet = new Set(existingBeats.map((b) => b.id));
    const orderedIds = input.orderedBeatIds.filter((bid) => validSet.has(bid));
    for (const b of existingBeats) {
      if (!orderedIds.includes(b.id)) orderedIds.push(b.id);
    }

    await prisma.$transaction(
      orderedIds.map((bid, idx) =>
        prisma.storyBeat.update({
          where: { id: bid },
          data: { sortOrder: idx },
        })
      )
    );

    const beats = await prisma.storyBeat.findMany({
      where: { projectId: project.id },
      include: {
        scene: {
          select: { id: true, sceneNumber: true, heading: true, screenplayId: true },
        },
        storyStructure: { select: { id: true, name: true } },
      },
      orderBy: { sortOrder: "asc" },
    });

    return apiOk({ beats });
  } catch (err) {
    return handleApiError(err);
  }
}
