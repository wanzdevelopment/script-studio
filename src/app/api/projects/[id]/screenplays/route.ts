import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { SCRIPT_FORMATS } from "@/lib/domain/enums";

const CreateScreenplaySchema = z.object({
  title: z.string().trim().min(1).max(200),
  formatStandard: z.enum(SCRIPT_FORMATS).optional(),
  episodeId: z.string().trim().nullable().optional(),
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
      select: { id: true },
    });
    if (!project) return apiError("Project not found", 404);

    const screenplays = await prisma.screenplay.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { createdAt: "asc" },
    });

    return apiOk({ screenplays });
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
      select: { id: true, scriptFormat: true },
    });
    if (!project) return apiError("Project not found", 404);

    const body = await request.json();
    const input = CreateScreenplaySchema.parse(body);

    const formatStandard = input.formatStandard ?? project.scriptFormat;

    const screenplay = await prisma.$transaction(async (tx) => {
      const created = await tx.screenplay.create({
        data: {
          projectId: project.id,
          episodeId: input.episodeId || null,
          title: input.title,
          formatStandard,
          pageCount: 1,
          wordCount: 0,
          sceneCount: 1,
          estimatedRuntimeMin: 1,
        },
      });

      const scene = await tx.scene.create({
        data: {
          screenplayId: created.id,
          sceneNumber: "1",
          heading: "",
          sortOrder: 0,
        },
      });

      const firstEl = await tx.scriptElement.create({
        data: {
          screenplayId: created.id,
          sceneId: scene.id,
          type: "scene_heading",
          content: "",
          sortOrder: 0,
        },
      });

      const secondEl = await tx.scriptElement.create({
        data: {
          screenplayId: created.id,
          sceneId: scene.id,
          type: "action",
          content: "",
          sortOrder: 1,
        },
      });

      const snapshot = JSON.stringify([
        { id: firstEl.id, type: firstEl.type, content: "", sceneId: scene.id },
        { id: secondEl.id, type: secondEl.type, content: "", sceneId: scene.id },
      ]);

      const version = await tx.screenplayVersion.create({
        data: {
          screenplayId: created.id,
          versionNumber: 1,
          label: "Draft 1",
          isCurrent: true,
          snapshotJson: snapshot,
        },
      });

      return tx.screenplay.update({
        where: { id: created.id },
        data: { currentVersionId: version.id },
      });
    });

    return apiOk({ screenplay }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
