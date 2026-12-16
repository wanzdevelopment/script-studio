import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/responses";
import { requireAuth } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { safeJsonParse, STRUCTURE_TYPES } from "@/lib/domain/enums";
import {
  buildStructureSectionsPreset,
  StoryStructureSectionSchema,
} from "@/lib/story/templates";

const CreateStructureSchema = z.object({
  templateType: z.enum(STRUCTURE_TYPES).default("three_act"),
  name: z.string().trim().min(1).max(200),
  description: z.string().max(4000).optional().default(""),
  episodeId: z.string().trim().nullable().optional(),
  sections: z.array(StoryStructureSectionSchema).optional(),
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

    const [structures, scenes, characters, events] = await Promise.all([
      prisma.storyStructure.findMany({
        where: { projectId: project.id },
        orderBy: { createdAt: "asc" },
      }),
      prisma.scene.findMany({
        where: {
          deletedAt: null,
          screenplay: { projectId: project.id, deletedAt: null },
        },
        select: { id: true, sceneNumber: true, heading: true, screenplayId: true },
        orderBy: { sortOrder: "asc" },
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
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.timelineEvent.findMany({
        where: { projectId: project.id },
        select: { id: true, title: true, storyDateLabel: true },
        orderBy: { chronologyOrder: "asc" },
      }),
    ]);

    return apiOk({
      structures: structures.map((st) => ({
        ...st,
        sections: safeJsonParse(st.sectionsJson, []),
      })),
      scenes,
      characters,
      events,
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
    const { user, workspace } = await requireAuth();
    const { id } = await context.params;

    const project = await prisma.project.findFirst({
      where: { id, workspaceId: workspace.id, deletedAt: null },
      select: { id: true },
    });
    if (!project) return apiError("Project not found", 404);

    const body = await request.json();
    const input = CreateStructureSchema.parse(body);

    const sections =
      input.sections && input.sections.length > 0
        ? input.sections
        : buildStructureSectionsPreset(
            input.templateType,
            user.uiLanguage === "en" ? "en" : "vi"
          );

    const created = await prisma.storyStructure.create({
      data: {
        projectId: project.id,
        episodeId: input.episodeId || null,
        templateType: input.templateType,
        name: input.name,
        description: input.description,
        sectionsJson: JSON.stringify(sections),
      },
    });

    return apiOk(
      {
        structure: {
          ...created,
          sections,
        },
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
