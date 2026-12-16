import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { PROJECT_STATUSES } from "@/lib/domain/enums";

const CreateEpisodeSchema = z.object({
  episodeNumber: z.number().int().min(1).optional(),
  title: z.string().trim().min(1).max(200),
  logline: z.string().max(2000).optional().default(""),
  synopsis: z.string().max(20000).optional().default(""),
  mainConflict: z.string().max(5000).optional().default(""),
  characterFocus: z.array(z.string()).optional().default([]),
  storyArc: z.string().trim().max(200).optional().default(""),
  status: z.enum(PROJECT_STATUSES).optional().default("idea"),
  notes: z.string().max(20000).optional().default(""),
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
        project: { workspaceId: workspace.id, deletedAt: null },
      },
      include: { project: { select: { id: true, scriptFormat: true } } },
    });
    if (!season) return apiError("Season not found", 404);

    const body = await request.json();
    const input = CreateEpisodeSchema.parse(body);

    const existingCount = await prisma.episode.count({
      where: { seasonId: season.id, deletedAt: null },
    });
    const epNum = input.episodeNumber ?? existingCount + 1;

    const created = await prisma.$transaction(async (tx) => {
      const ep = await tx.episode.create({
        data: {
          projectId: season.project.id,
          seasonId: season.id,
          episodeNumber: epNum,
          title: input.title,
          logline: input.logline,
          synopsis: input.synopsis,
          mainConflict: input.mainConflict,
          characterFocusJson: JSON.stringify(input.characterFocus),
          storyArc: input.storyArc,
          status: input.status,
          notes: input.notes,
          sortOrder: existingCount,
        },
      });

      const screenplay = await tx.screenplay.create({
        data: {
          projectId: season.project.id,
          episodeId: ep.id,
          title: `${epNum}. ${input.title}`,
          formatStandard: season.project.scriptFormat,
          pageCount: 1,
          wordCount: 0,
          sceneCount: 1,
          estimatedRuntimeMin: 1,
        },
      });

      const scene = await tx.scene.create({
        data: {
          screenplayId: screenplay.id,
          sceneNumber: "1",
          heading: "",
          sortOrder: 0,
        },
      });

      const el1 = await tx.scriptElement.create({
        data: {
          screenplayId: screenplay.id,
          sceneId: scene.id,
          type: "scene_heading",
          content: "",
          sortOrder: 0,
        },
      });

      const el2 = await tx.scriptElement.create({
        data: {
          screenplayId: screenplay.id,
          sceneId: scene.id,
          type: "action",
          content: "",
          sortOrder: 1,
        },
      });

      const v1 = await tx.screenplayVersion.create({
        data: {
          screenplayId: screenplay.id,
          versionNumber: 1,
          label: "Draft 1",
          isCurrent: true,
          snapshotJson: JSON.stringify([
            { id: el1.id, type: el1.type, content: "", sceneId: scene.id },
            { id: el2.id, type: el2.type, content: "", sceneId: scene.id },
          ]),
        },
      });

      await tx.screenplay.update({
        where: { id: screenplay.id },
        data: { currentVersionId: v1.id },
      });

      return { ep, screenplay };
    });

    return apiOk(
      {
        episode: {
          ...created.ep,
          characterFocus: input.characterFocus,
          primaryScreenplay: created.screenplay,
        },
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
