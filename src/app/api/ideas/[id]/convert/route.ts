import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import {
  buildDefaultProjectSettings,
  defaultStructureForProjectType,
  isEpisodicProjectType,
  PROJECT_TYPES,
  SCRIPT_FORMATS,
} from "@/lib/domain/enums";

const ConvertIdeaSchema = z.object({
  projectType: z.enum(PROJECT_TYPES).default("feature_film"),
  scriptFormat: z.enum(SCRIPT_FORMATS).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user, workspace } = await requireAuth();
    const { id } = await context.params;

    const idea = await prisma.idea.findFirst({
      where: { id, workspaceId: workspace.id, deletedAt: null },
    });
    if (!idea) return apiError("Idea not found", 404);

    const rawBody = await request.json().catch(() => ({}));
    const input = ConvertIdeaSchema.parse(rawBody);

    const resolvedFormat =
      input.scriptFormat ??
      (user.defaultScriptFormat === "vietnamese_custom"
        ? "vietnamese_custom"
        : "international");
    const defaultSettings = buildDefaultProjectSettings(resolvedFormat);

    const result = await prisma.$transaction(async (tx) => {
      const project = await tx.project.create({
        data: {
          workspaceId: workspace.id,
          title: idea.title,
          projectType: input.projectType,
          genre: idea.genre,
          writingLanguage: user.defaultWritingLanguage || "vi",
          scriptFormat: resolvedFormat,
          shortDescription: idea.coreConcept,
          logline: idea.coreConcept.slice(0, 500),
          status: "in_development",
          structureType: defaultStructureForProjectType(input.projectType),
          lastOpenedAt: new Date(),
        },
      });

      await tx.projectSettings.create({
        data: {
          projectId: project.id,
          ...defaultSettings,
        },
      });

      await tx.storyBible.create({
        data: {
          projectId: project.id,
          mainTheme: idea.theme,
          worldOverview: idea.notes,
        },
      });

      if (isEpisodicProjectType(input.projectType)) {
        await tx.season.create({
          data: {
            projectId: project.id,
            seasonNumber: 1,
            title: user.defaultWritingLanguage === "en" ? "Season 1" : "Mùa 1",
            sortOrder: 1,
          },
        });
      } else {
        const sp = await tx.screenplay.create({
          data: {
            projectId: project.id,
            title: idea.title,
            formatStandard: resolvedFormat,
          },
        });
        const v1 = await tx.screenplayVersion.create({
          data: {
            screenplayId: sp.id,
            versionNumber: 1,
            label: "Draft 1",
            isCurrent: true,
            snapshotJson: "[]",
          },
        });
        await tx.screenplay.update({
          where: { id: sp.id },
          data: { currentVersionId: v1.id },
        });
      }

      const updatedIdea = await tx.idea.update({
        where: { id: idea.id },
        data: {
          projectId: project.id,
          convertedProjectId: project.id,
        },
      });

      return { project, idea: updatedIdea };
    });

    return apiOk(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
