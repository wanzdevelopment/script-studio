import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/domain/enums";

const CreateSeasonSchema = z.object({
  seasonNumber: z.number().int().min(1).optional(),
  title: z.string().trim().min(1).max(200),
  logline: z.string().max(2000).optional().default(""),
  synopsis: z.string().max(10000).optional().default(""),
  seasonArc: z.string().max(5000).optional().default(""),
  notes: z.string().max(10000).optional().default(""),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { workspace } = await requireAuth();
    const { id } = await context.params;

    const project = await prisma.project.findFirst({
      where: { id, workspaceId: workspace.id, deletedAt: null },
      select: { id: true, title: true, projectType: true, scriptFormat: true },
    });
    if (!project) return apiError("Project not found", 404);

    const [seasons, characters] = await Promise.all([
      prisma.season.findMany({
        where: { projectId: project.id, deletedAt: null },
        orderBy: [{ sortOrder: "asc" }, { seasonNumber: "asc" }],
        include: {
          episodes: {
            where: { deletedAt: null },
            orderBy: [{ sortOrder: "asc" }, { episodeNumber: "asc" }],
            include: {
              screenplays: {
                where: { deletedAt: null },
                orderBy: { createdAt: "asc" },
                select: {
                  id: true,
                  title: true,
                  pageCount: true,
                  wordCount: true,
                  sceneCount: true,
                  _count: { select: { versions: true } },
                },
              },
              _count: {
                select: {
                  beats: true,
                  timelineEvents: true,
                  notesRel: { where: { deletedAt: null } },
                },
              },
            },
          },
        },
      }),
      prisma.character.findMany({
        where: {
          workspaceId: workspace.id,
          deletedAt: null,
          OR: [
            { projectId: project.id },
            { projectAppearances: { some: { projectId: project.id } } },
          ],
        },
        select: { id: true, name: true, role: true },
        orderBy: { name: "asc" },
      }),
    ]);

    const enrichedSeasons = seasons.map((s) => ({
      ...s,
      episodes: s.episodes.map((ep) => ({
        ...ep,
        characterFocus: safeJsonParse<string[]>(ep.characterFocusJson, []),
        primaryScreenplay: ep.screenplays[0] ?? null,
      })),
    }));

    return apiOk({
      project,
      seasons: enrichedSeasons,
      characters,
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
    const input = CreateSeasonSchema.parse(body);

    const existingCount = await prisma.season.count({
      where: { projectId: project.id, deletedAt: null },
    });

    const season = await prisma.season.create({
      data: {
        projectId: project.id,
        seasonNumber: input.seasonNumber ?? existingCount + 1,
        title: input.title,
        logline: input.logline,
        synopsis: input.synopsis,
        seasonArc: input.seasonArc,
        notes: input.notes,
        sortOrder: existingCount,
      },
      include: {
        episodes: true,
      },
    });

    return apiOk({ season }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
